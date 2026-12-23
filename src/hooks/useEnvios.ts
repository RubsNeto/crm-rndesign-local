import { useCallback } from "react";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useAuth } from "@/hooks/useAuth";
import { mostrarMensagens, relerConversa, type Conversation, type Message } from "@/hooks/useConversations";
import { textoDoErro } from "@/lib/erroNaTela";
import type { Envio } from "@/lib/mensagensDaConversa";
import { viaValor } from "@/lib/via";

/** O provedor responde em até 15 s. Passou muito disso, a resposta se perdeu no caminho. */
const LIMITE_MS = 45_000;

type Pedido = Pick<Envio, "id" | "texto" | "nota" | "quando">;
type ConversaDoEnvio = Pick<Conversation, "id" | "org_id" | "provider">;

/** Uma por vez em cada conversa: chegam ao cliente na ordem em que a pessoa escreveu. */
const filas = new Map<string, Promise<unknown>>();
function naVez<T>(conversationId: string, fazer: () => Promise<T>): Promise<T> {
  const vez = (filas.get(conversationId) ?? Promise.resolve()).then(fazer, fazer);
  filas.set(conversationId, vez);
  return vez;
}

/** A mensagem falhou no provedor, mas ficou na conversa: o motivo aparece nela, e não num aviso à parte. */
class FalhaNoEnvio extends Error {
  constructor(motivo: string, readonly mensagem: Message | null) {
    super(motivo);
  }
}

async function falhaDaFunction(error: unknown): Promise<FalhaNoEnvio> {
  // A resposta só pode ser lida uma vez: a cópia guarda a mensagem, e o motivo sai da original.
  const corpo = error instanceof FunctionsHttpError && typeof error.context?.clone === "function"
    ? await (error.context as Response).clone().json().catch(() => null)
    : null;
  return new FalhaNoEnvio((await erroDeFunction(error, "A mensagem não saiu.")).message, corpo?.mensagem ?? null);
}

async function mandar(conversa: ConversaDoEnvio, { id, texto }: Pedido): Promise<Message | null> {
  const fn =
    conversa.provider === "evolution" ? "evolution-send-message"
    : conversa.provider === "zernio" ? "zernio-send-message"
    : "meta-send-message";
  const { data, error } = await supabase.functions.invoke(fn, {
    body: { conversation_id: conversa.id, content: texto, envio_id: id },
    timeout: LIMITE_MS,
  });
  if (error) throw await falhaDaFunction(error);
  if (data?.error) throw new FalhaNoEnvio(data.error, data.mensagem ?? null);
  // Momento de valor da telemetria: a equipe respondeu o cliente. Não contam a nota
  // interna nem a conversa de demonstração, em que o envio é simulado e nada sai.
  if (!data?.simulated) viaValor("mensagem_enviada");
  if (data?.warning) toast.warning(data.warning);
  return data?.mensagem ?? null;
}

async function anotar(conversa: ConversaDoEnvio, { id, texto }: Pedido, autor: string | null): Promise<Message | null> {
  const { data, error } = await supabase
    .from("conversation_messages")
    .insert({
      id,
      conversation_id: conversa.id,
      org_id: conversa.org_id,
      direction: "outbound",
      content: texto,
      is_internal_note: true,
      sent_by: autor,
      type: "text",
      status: "sent",
    })
    .select("*")
    .maybeSingle();
  // Valor repetido: a nota já tinha entrado, e só a resposta se perdeu.
  if (error && error.code !== "23505") throw error;
  return data;
}

const chaveDaConversa = (conversationId: string) => ["enviar", conversationId];

/**
 * O que a pessoa manda numa conversa. A mensagem aparece na hora e sai em seguida, uma por vez.
 * O id nasce aqui e é o que ela terá no banco: tentar de novo nunca deixa duas na conversa nem
 * manda duas ao cliente. Trocar de tela não interrompe o envio.
 */
export function useEnvios(conversa: ConversaDoEnvio) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const mutationKey = chaveDaConversa(conversa.id);

  const { mutate } = useMutation({
    mutationKey,
    // Fica até a pessoa resolver: uma que falhou não some sozinha.
    gcTime: Infinity,
    mutationFn: (pedido: Pedido) =>
      naVez(conversa.id, () => (pedido.nota ? anotar(conversa, pedido, user?.id ?? null) : mandar(conversa, pedido))),
    onSuccess: async (mensagem, pedido) => {
      if (mensagem) mostrarMensagens(queryClient, conversa.id, [mensagem]);
      else await queryClient.invalidateQueries({ queryKey: ["messages", conversa.id] });
      // Quem responde assume a conversa: o topo dela e a lista mudam.
      if (!pedido.nota) void relerConversa(queryClient, conversa.org_id, conversa.id);
    },
    onError: (erro) => {
      if (erro instanceof FalhaNoEnvio && erro.mensagem) mostrarMensagens(queryClient, conversa.id, [erro.mensagem]);
    },
  });

  const envios = useMutationState({
    filters: { mutationKey, predicate: (m) => m.state.status !== "success" },
    select: ({ state }): Envio => ({
      ...(state.variables as Pedido),
      falha: state.status === "error" ? textoDoErro(state.error, "Confira a sua conexão e tente de novo.") : null,
      semInternet: state.isPaused,
    }),
  });

  // Fixas entre um desenho e outro: as bolhas da conversa dependem delas.
  const enviar = useCallback(
    (texto: string, nota: boolean) => mutate({ id: crypto.randomUUID(), texto, nota, quando: new Date().toISOString() }),
    [mutate],
  );
  /** Tira da tela uma que falhou antes de chegar ao servidor. */
  const apagar = useCallback((id: string) => {
    const cache = queryClient.getMutationCache();
    for (const m of cache.findAll({ mutationKey: chaveDaConversa(conversa.id), status: "error" })) {
      if ((m.state.variables as Pedido).id === id) cache.remove(m);
    }
  }, [queryClient, conversa.id]);
  const tentarDeNovo = useCallback(({ id, texto, nota }: Pick<Envio, "id" | "texto" | "nota">) => {
    apagar(id);
    mutate({ id, texto, nota, quando: new Date().toISOString() });
  }, [apagar, mutate]);

  return { envios, enviar, tentarDeNovo, apagar };
}
