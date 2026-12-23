import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Conversation } from "@/hooks/useConversations";

/**
 * As conversas que já estão no navegador, mudadas no lugar. O tempo real manda a linha
 * inteira da conversa que mudou: trocar só ela poupa ler a lista de novo a cada mensagem.
 */

export interface PaginaDeConversas {
  linhas: Conversation[];
  /** Veio incompleta: depois dela não há mais. */
  fim: boolean;
}
export type PaginasDeConversas = InfiniteData<PaginaDeConversas, number>;

function ehPaginas(dados: unknown): dados is PaginasDeConversas {
  const pages = (dados as PaginasDeConversas | null | undefined)?.pages;
  return Array.isArray(pages) && pages.every((p) => Array.isArray(p?.linhas));
}

/** As conversas das páginas lidas, uma vez cada: quem sobe na lista entre duas leituras vem repetido. */
export function linhasLidas(dados: PaginasDeConversas): Conversation[] {
  const vistas = new Set<string>();
  return dados.pages.flatMap((p) => p.linhas).filter((c) => !vistas.has(c.id) && vistas.add(c.id));
}

/** O cliente espera por uma pessoa da equipe: falou por último, e não é a IA que atende. */
export function ehPendente(c: Pick<Conversation, "status" | "aguardando_desde">): boolean {
  return c.status === "human_takeover" && !!c.aguardando_desde;
}

/** A última mensagem primeiro. No Modo foco, quem espera por uma pessoa vem antes. */
export function naOrdem(conversas: readonly Conversation[], foco: boolean): Conversation[] {
  const quando = (c: Conversation) => c.last_message_at ?? "";
  return [...conversas].sort((a, b) => {
    if (foco && ehPendente(a) !== ehPendente(b)) return ehPendente(a) ? -1 : 1;
    if (quando(a) !== quando(b)) return quando(a) > quando(b) ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
}

/** A conversa com o que mudou. O tempo real não manda o contato: o que está na tela só vale enquanto for o mesmo. */
export function comMudanca(antes: Conversation, mudanca: Partial<Conversation>): Conversation {
  const outroContato = mudanca.contact === undefined && mudanca.contact_id !== undefined && mudanca.contact_id !== antes.contact_id;
  return { ...antes, ...mudanca, ...(outroContato ? { contact: null } : {}) };
}

/**
 * Troca uma conversa onde ela aparece: a lista em páginas, a lista simples ou ela sozinha.
 * `null` tira. Sem ela ali, devolve o mesmo objeto, e nada se redesenha.
 */
export function trocarConversa(dados: unknown, id: string, trocar: (c: Conversation) => Conversation | null): unknown {
  const nasLinhas = (linhas: Conversation[]) =>
    linhas.some((c) => c.id === id) ? linhas.flatMap((c) => (c.id === id ? trocar(c) ?? [] : [c])) : linhas;
  if (Array.isArray(dados)) return nasLinhas(dados);
  if (ehPaginas(dados)) {
    const pages = dados.pages.map((p) => {
      const linhas = nasLinhas(p.linhas);
      return linhas === p.linhas ? p : { ...p, linhas };
    });
    return pages.every((p, i) => p === dados.pages[i]) ? dados : { ...dados, pages };
  }
  return (dados as Conversation | null | undefined)?.id === id ? trocar(dados as Conversation) : dados;
}

/**
 * Encaixa na lista o que o servidor disse de algumas conversas. A que veio entra ou é trocada;
 * a que não veio saiu do filtro (mudou de dono ou de número, por exemplo).
 */
export function encaixar(dados: PaginasDeConversas, pedidas: readonly string[], vindas: readonly Conversation[]): PaginasDeConversas {
  const novas = new Map(vindas.map((c) => [c.id, c]));
  const pages = dados.pages.map((p) => ({
    ...p,
    linhas: p.linhas.flatMap((c) => {
      const nova = novas.get(c.id);
      novas.delete(c.id);
      return nova ?? (pedidas.includes(c.id) ? [] : [c]);
    }),
  }));
  if (novas.size) pages[0] = { ...pages[0], linhas: [...novas.values(), ...pages[0].linhas] };
  return { ...dados, pages };
}

const DA_EMPRESA = (orgId: string | null | undefined) => ["conversations", orgId] as const;

/** Muda uma conversa nas listas que a mostram: a das Conversas e a da aba do negócio. `null` tira. */
export function mudarNasListas(
  queryClient: QueryClient, orgId: string | null | undefined, id: string, mudanca: Partial<Conversation> | null,
): void {
  queryClient.setQueriesData({ queryKey: DA_EMPRESA(orgId) }, (dados: unknown) =>
    trocarConversa(dados, id, (c) => (mudanca ? comMudanca(c, mudanca) : null)));
}

/** Muda uma conversa em toda tela que a mostra: as listas e a aberta. */
export function mudarConversa(
  queryClient: QueryClient, orgId: string | null | undefined, id: string, mudanca: Partial<Conversation>,
): void {
  mudarNasListas(queryClient, orgId, id, mudanca);
  queryClient.setQueryData(["conversation", id], (dados: unknown) => trocarConversa(dados, id, (c) => comMudanca(c, mudanca)));
}

/** A conversa como já está em alguma lista: abre na hora, enquanto a leitura dela não chega. */
export function acharConversa(queryClient: QueryClient, orgId: string | null | undefined, id: string): Conversation | undefined {
  for (const [, dados] of queryClient.getQueriesData<unknown>({ queryKey: DA_EMPRESA(orgId) })) {
    const linhas: Conversation[] = Array.isArray(dados) ? dados : ehPaginas(dados) ? dados.pages.flatMap((p) => p.linhas) : [];
    const achada = linhas.find((c) => c.id === id);
    if (achada) return achada;
  }
  return undefined;
}
