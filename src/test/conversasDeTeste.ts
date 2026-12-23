import { vi } from "vitest";
import type { Conversation } from "@/hooks/useConversations";
import type { ContagemDeConversas, FiltroDeConversas } from "@/hooks/useListaDeConversas";
import { ehPendente, naOrdem } from "@/lib/listaDeConversas";
import { conversationName } from "@/lib/nomeDaConversa";

/**
 * As conversas do servidor, para os testes de tela:
 * `vi.mock("@/hooks/useListaDeConversas", () => import("@/test/conversasDeTeste"))` e, no mock de
 * `useConversations`, o `useConversation` daqui. O teste muda `servidor` e zera no `beforeEach`.
 */
type ConversaDeTeste = Partial<Conversation> & { id: string };

const INICIO = {
  /** undefined: a primeira leitura ainda não chegou. */
  conversas: [] as ConversaDeTeste[] | undefined,
  /** Quem está logado, para o Modo foco. */
  eu: "u1",
  lendoALista: false,
  erroDaLista: null as Error | null,
  temMais: false,
  lendoAConversa: false,
  erroDaConversa: null as Error | null,
};

export const servidor = { ...INICIO };
export const lerDeNovo = vi.fn();
export const buscarMais = vi.fn();

export function zerarServidor(mudancas: Partial<typeof INICIO> = {}) {
  Object.assign(servidor, INICIO, mudancas);
  lerDeNovo.mockReset();
  buscarMais.mockReset();
}

export const CONVERSAS_POR_PAGINA = 50;
export const SEM_NUMERO = "sem";

const todas = () => servidor.conversas as Conversation[] | undefined;

export function useListaDeConversas({ busca, conta, canal, minhas }: FiltroDeConversas) {
  const termo = busca.trim().toLowerCase();
  const achadas = todas()?.filter((c) =>
    (!termo || `${conversationName(c)} ${c.phone_number} ${c.last_message_preview}`.toLowerCase().includes(termo))
    && (!conta || c.channel_account_id === (conta === SEM_NUMERO ? null : conta))
    && (!canal || c.channel === canal)
    && (!minhas || c.assigned_to === servidor.eu));
  return {
    conversas: achadas && naOrdem(achadas, minhas),
    carregando: !achadas && !servidor.erroDaLista,
    erro: servidor.erroDaLista,
    lendo: servidor.lendoALista,
    temMais: servidor.temMais,
    buscandoMais: false,
    falhouAMais: false,
    buscarMais,
    lerDeNovo,
  };
}

export function useContagemDeConversas(): { data: ContagemDeConversas | undefined } {
  const conversas = todas();
  if (!conversas) return { data: undefined };
  const minhas = conversas.filter((c) => c.assigned_to === servidor.eu);
  const grupos = new Map<string, ContagemDeConversas["porConta"][number]>();
  for (const c of conversas) {
    const chave = `${c.channel_account_id ?? ""}|${c.channel}`;
    const grupo = grupos.get(chave) ?? { conta: c.channel_account_id ?? null, canal: c.channel, total: 0, minhas: 0 };
    grupos.set(chave, { ...grupo, total: grupo.total + 1, minhas: grupo.minhas + (minhas.includes(c) ? 1 : 0) });
  }
  return {
    data: {
      porConta: [...grupos.values()],
      abertas: conversas.filter((c) => c.status !== "closed").length,
      minhas: minhas.length,
      esperandoPorMim: minhas.filter(ehPendente).length,
    },
  };
}

/** Uma conversa só, como a tela a lê: `null` quando não existe ou não é da pessoa. */
export function useConversation(id: string | null) {
  const achada = todas()?.find((c) => c.id === id);
  const falhou = servidor.erroDaConversa;
  return {
    data: !id || (!achada && (falhou || !todas())) ? undefined : achada ?? null,
    isFetching: !!id && servidor.lendoAConversa,
    error: id ? falhou : null,
    refetch: lerDeNovo,
  };
}
