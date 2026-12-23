import { useEffect, useId } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAoVivo } from "@/hooks/useAoVivo";
import { useOrgId } from "@/hooks/useOrgId";
import type { Database } from "@/integrations/supabase/types";
import { exigirQueGravou } from "@/lib/gravacao";
import { acharConversa, mudarConversa, mudarNasListas } from "@/lib/listaDeConversas";
import { comMensagens, MENSAGENS_NA_TELA } from "@/lib/mensagensDaConversa";
import { reler, telasDoContato } from "@/lib/releitura";

export type ConversationStatus = Database["public"]["Enums"]["conversation_status"];
export type LinhaDaConversa = Database["public"]["Tables"]["conversations"]["Row"];
export type Message = Database["public"]["Tables"]["conversation_messages"]["Row"];

/** Conversa com o contato embutido para exibir nome/avatar na lista. */
export interface Conversation extends LinhaDaConversa {
  contact: { id: string; first_name: string; last_name: string | null; avatar_url: string | null; owner_id?: string | null } | null;
}

export const COLUNAS_DA_CONVERSA = `
  *,
  contact:contacts(id, first_name, last_name, avatar_url, owner_id)
` as const;

/** Lê uma conversa e põe o que veio em toda tela que a mostra. Fora da carteira, ela sai das listas. */
function leituraDaConversa(queryClient: QueryClient, orgId: string | null | undefined, id: string) {
  return {
    queryKey: ["conversation", id],
    queryFn: async (): Promise<Conversation | null> => {
      const { data, error } = await supabase
        .from("conversations")
        .select(COLUNAS_DA_CONVERSA)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      const conversa = (data ?? null) as unknown as Conversation | null;
      mudarNasListas(queryClient, orgId, id, conversa);
      return conversa;
    },
  };
}

/** Confere uma conversa que a pessoa acabou de mudar. Se falhar, o tempo real ainda traz a mudança. */
export async function relerConversa(queryClient: QueryClient, orgId: string | null | undefined, id: string): Promise<void> {
  await queryClient.fetchQuery({ ...leituraDaConversa(queryClient, orgId, id), staleTime: 0 }).catch(() => undefined);
}

/** A conversa aberta. Se já está na lista, aparece na hora; `null` quando não existe ou não é da pessoa. */
export function useConversation(id: string | null) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useQuery({
    ...leituraDaConversa(queryClient, orgId, id ?? ""),
    enabled: !!id,
    // Confere sempre que abre: se ela foi para outra pessoa, o tempo real não avisa.
    staleTime: 0,
    refetchOnMount: true,
    initialData: () => (id ? acharConversa(queryClient, orgId, id) : undefined),
    initialDataUpdatedAt: 0,
  });
}

/**
 * As conversas de um contato, a mais recente primeiro, com realtime (a aba Conversa e o
 * último contato do negócio). A chave começa por ["conversations", orgId]: assumir,
 * devolver, enviar e marcar como lida já mudam as conversas desse prefixo. Sem contato, nada.
 */
export function useConversasDoContato(contactId: string | null) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const instanceId = useId();

  useEffect(() => {
    if (!orgId || !contactId) return;
    const channel = supabase
      .channel(`conversas-do-contato:${contactId}:${instanceId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations", filter: `contact_id=eq.${contactId}` },
        () => queryClient.invalidateQueries({ queryKey: ["conversations", orgId, "do-contato", contactId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [orgId, contactId, queryClient, instanceId]);

  return useQuery({
    queryKey: ["conversations", orgId, "do-contato", contactId],
    enabled: !!orgId && !!contactId,
    // O canal só existe com a tela aberta: o que mudou com ela fechada só aparece relendo.
    refetchOnMount: "always",
    queryFn: async (): Promise<Conversation[]> => {
      const { data, error } = await supabase
        .from("conversations")
        .select(COLUNAS_DA_CONVERSA)
        .eq("org_id", orgId!)
        .eq("contact_id", contactId!)
        .order("last_message_at", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as unknown as Conversation[];
    },
  });
}

/** Mostra na conversa as mensagens que chegaram, saíram ou mudaram, sem ler as outras de novo. */
export function mostrarMensagens(queryClient: QueryClient, conversationId: string, vindas: Message[]): void {
  const queryKey = ["messages", conversationId];
  queryClient.setQueryData<Message[]>(queryKey, (antes) => antes && comMensagens(antes, vindas));
  // Uma leitura que já estava a caminho traria a conversa de antes delas: ela recomeça.
  if (queryClient.isFetching({ queryKey, exact: true })) void queryClient.invalidateQueries({ queryKey, exact: true });
}

/** Mensagens de uma conversa, ao vivo: cada aviso traz a mensagem inteira e muda só ela. */
export function useMessages(conversationId: string | null) {
  const queryClient = useQueryClient();
  const chave = ["messages", conversationId];

  const consulta = useQuery({
    queryKey: chave,
    enabled: !!conversationId,
    // O canal só existe com a conversa aberta: o que chegou com ela fechada só aparece relendo.
    refetchOnMount: "always",
    queryFn: async (): Promise<Message[]> => {
      const { data, error } = await supabase
        .from("conversation_messages")
        .select("*")
        .eq("conversation_id", conversationId!)
        // Da mais nova para trás: numa conversa com mais de 1.000 mensagens, a ordem contrária
        // traria só as antigas e a de hoje não apareceria.
        .order("sent_at", { ascending: false })
        .limit(MENSAGENS_NA_TELA);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  useAoVivo<Message>({
    canal: conversationId ? `mensagens:${conversationId}` : null,
    tabela: "conversation_messages",
    filtro: `conversation_id=eq.${conversationId}`,
    lendo: consulta.isFetching,
    aoMudar: (mensagem) => mostrarMensagens(queryClient, conversationId!, [mensagem]),
    aoEntrar: async () => {
      const lidas = queryClient.getQueryData<Message[]>(chave);
      if (!lidas) return;
      const gravadaPorUltimo = lidas.reduce((maior, m) => (m.created_at > maior ? m.created_at : maior), "");
      const novas = supabase.from("conversation_messages").select("*").eq("conversation_id", conversationId!);
      const { data } = await (gravadaPorUltimo ? novas.gt("created_at", gravadaPorUltimo) : novas).limit(MENSAGENS_NA_TELA);
      if (data?.length) mostrarMensagens(queryClient, conversationId!, data);
    },
    aoVoltar: () => void queryClient.invalidateQueries({ queryKey: chave }),
  });

  return consulta;
}

interface StatusVars {
  id: string;
  status: ConversationStatus;
  assigned_to?: string | null;
  team_id?: string | null;
}

/** Atualiza status/atribuição da conversa (assumir, devolver, transferir, encerrar). */
export function useUpdateConversation() {
  const queryClient = useQueryClient();
  const orgId = useOrgId();

  return useMutation({
    mutationFn: async ({ id, ...patch }: StatusVars) => {
      const { data, error } = await supabase
        .from("conversations")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select(COLUNAS_DA_CONVERSA)
        .maybeSingle();
      if (error) throw error;
      exigirQueGravou(data && [data], "Esta conversa");
      return data as unknown as Conversation;
    },
    onSuccess: (conversa) => {
      mudarConversa(queryClient, orgId, conversa.id, conversa);
      return reler(queryClient, [["conversations", orgId, "contagem"]]);
    },
  });
}

/**
 * Passa a conversa para outra pessoa (ou para a fila, com `para` nulo) pela função do banco, que
 * confere a carteira. `comOCliente` leva também o cliente, com o que está em aberto. `manterIA`
 * troca só a pessoa: a IA segue atendendo, se estava.
 */
export function usePassarConversa() {
  const queryClient = useQueryClient();
  const orgId = useOrgId();
  return useMutation({
    mutationFn: async ({ conversationId, para, comOCliente = false, manterIA = false }: {
      conversationId: string; para: string | null; comOCliente?: boolean; manterIA?: boolean;
    }) => {
      const { error } = await supabase.rpc("passar_conversa", {
        p_conversa: conversationId, p_para: para as string, p_com_o_cliente: comOCliente, p_tirar_da_ia: !manterIA,
      });
      if (error) throw error;
    },
    onSuccess: () => reler(queryClient, [...telasDoContato(orgId), ["agent-load", orgId], ["agent-conversations", orgId]]),
  });
}

/** Vincula (ou desvincula) a conversa a um contato do CRM. */
export function useLinkConversationContact() {
  const queryClient = useQueryClient();
  const orgId = useOrgId();

  return useMutation({
    mutationFn: async ({ id, contactId }: { id: string; contactId: string | null }) => {
      const { data, error } = await supabase
        .from("conversations")
        .update({ contact_id: contactId, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      exigirQueGravou(data, "Esta conversa");
    },
    onSuccess: (_data, { id }) =>
      Promise.all([relerConversa(queryClient, orgId, id), reler(queryClient, [["conversations", orgId, "do-contato"]])]),
  });
}

/** Zera o contador de não lidas ao abrir a conversa. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  const orgId = useOrgId();

  return useMutation({
    mutationFn: async (conversationId: string) => {
      const { error } = await supabase
        .from("conversations")
        .update({ unread_count: 0 })
        .eq("id", conversationId)
        .neq("unread_count", 0);
      if (error) throw error;
    },
    onSuccess: (_data, conversationId) => mudarConversa(queryClient, orgId, conversationId, { unread_count: 0 }),
  });
}
