import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ordemForaDoSelect } from "@/test/ordemDaFuncao";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "o1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseAoVivo"));

import { canal, passo, pedidosDe, responderCom, zerarSupabase, type PedidoDaTela } from "@/test/supabaseAoVivo";
import { CONVERSAS_POR_PAGINA, SEM_NUMERO, useContagemDeConversas, useListaDeConversas, type FiltroDeConversas } from "./useListaDeConversas";

/** A lista das Conversas: páginas do servidor e o tempo real mudando só a conversa que mudou. */
type Linha = Record<string, unknown> & { id: string; last_message_at: string };
const linha = (id: string, minuto: number, extra: Record<string, unknown> = {}): Linha => ({
  id, org_id: "o1", channel: "whatsapp", channel_account_id: "n1", status: "ai_active", assigned_to: null, contact_id: `ct-${id}`,
  contact: { id: `ct-${id}`, first_name: id }, aguardando_desde: null, unread_count: 0,
  last_message_at: new Date(Date.UTC(2026, 11, 21, 12) + minuto * 60_000).toISOString(), ...extra,
});
/** O que o tempo real manda: a linha da tabela, sem o contato. */
const aviso = ({ contact: _contato, ...resto }: Linha) => resto;

const banco = { conversas: [] as Linha[] };
/** O servidor de mentira: ordena pela última mensagem, filtra pelos ids e corta a página. */
function servir(pedido: PedidoDaTela) {
  if (pedido.de === "contar_conversas") return [{ conta: "n1", canal: "whatsapp", total: 2, abertas: 2, minhas: 1, esperando_por_mim: 1 }];
  const pedidas = passo(pedido, "in")?.[1] as string[] | undefined;
  const desde = passo(pedido, "gt")?.[1] as string | undefined;
  const [de, ate] = (passo(pedido, "range") ?? [0, 999]) as number[];
  return banco.conversas
    .filter((c) => (!pedidas || pedidas.includes(c.id)) && (!desde || c.last_message_at > desde))
    .sort((a, b) => (a.last_message_at < b.last_message_at ? 1 : -1)).slice(de, ate + 1);
}
const paginas = () => pedidosDe("buscar_conversas").filter((p) => passo(p, "range"));
const perguntas = () => pedidosDe("buscar_conversas").filter((p) => passo(p, "in")).map((p) => passo(p, "in")![1]);

const TODAS: FiltroDeConversas = { busca: "", conta: null, canal: null, minhas: false };
function montar(filtro: FiltroDeConversas = TODAS) {
  // O padrão do app: nada fica velho sozinho.
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false, refetchOnWindowFocus: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return { cliente, wrapper, ...renderHook((f: FiltroDeConversas) => useListaDeConversas(f), { wrapper, initialProps: filtro }) };
}
type Tela = ReturnType<typeof montar>["result"];
const ids = (tela: Tela) => tela.current.conversas?.map((c) => c.id);
const chegar = (linhaNova: object) => act(async () => canal("conversas:o1").avisar(linhaNova));

beforeEach(() => {
  zerarSupabase();
  responderCom(servir);
  banco.conversas = [linha("a", 2), linha("b", 1)];
});
afterEach(() => focusManager.setFocused(undefined));

describe("o pedido da lista", () => {
  it("a busca e os filtros vão para o servidor, que olha a base inteira", async () => {
    const { rerender } = montar({ busca: "  ana ", conta: "n1", canal: null, minhas: false });
    await waitFor(() => expect(paginas()).toHaveLength(1));
    expect(paginas()[0].args).toEqual({ p_busca: "ana", p_conta: "n1" });
    rerender({ busca: "", conta: SEM_NUMERO, canal: null, minhas: false });
    await waitFor(() => expect(paginas()).toHaveLength(2));
    expect(paginas()[1].args).toEqual({ p_sem_conta: true });
    rerender({ busca: "", conta: null, canal: "instagram", minhas: true });
    await waitFor(() => expect(paginas()).toHaveLength(3));
    expect(paginas()[2].args).toEqual({ p_canal: "instagram", p_minhas: true });
  });

  it("a mais recente primeiro; no Modo foco, antes de tudo, quem espera por mim", async () => {
    montar();
    await waitFor(() => expect(paginas()).toHaveLength(1));
    const ordem = (p: PedidoDaTela) => p.passos.filter(([m]) => m === "order").map(([, coluna]) => coluna);
    expect(ordem(paginas()[0])).toEqual(["last_message_at", "id"]);
    montar({ ...TODAS, minhas: true });
    await waitFor(() => expect(paginas()).toHaveLength(2));
    expect(ordem(paginas()[1])).toEqual(["aguardando_desde", "last_message_at", "id"]);
    for (const p of paginas()) expect(ordemForaDoSelect(p.passos)).toEqual([]);
  });

  it("traz uma página por vez, e a seguinte começa depois das que já estão na tela", async () => {
    banco.conversas = Array.from({ length: 70 }, (_, i) => linha(`c${String(i).padStart(2, "0")}`, 100 - i));
    const { result } = montar();
    await waitFor(() => expect(result.current.conversas).toHaveLength(CONVERSAS_POR_PAGINA));
    expect(result.current.temMais).toBe(true);
    await act(async () => void (await result.current.buscarMais()));
    expect(passo(paginas()[1], "range")).toEqual([50, 99]);
    await waitFor(() => expect(result.current.conversas).toHaveLength(70));
    expect(result.current.temMais).toBe(false);
  });

  it("ao digitar, a lista anterior fica até a nova chegar", async () => {
    const { result, rerender } = montar();
    await waitFor(() => expect(ids(result)).toEqual(["a", "b"]));
    let responder = (_linhas: Linha[]) => {};
    responderCom((p) => (p.args?.p_busca ? new Promise<Linha[]>((ok) => (responder = ok)) : servir(p)));
    rerender({ ...TODAS, busca: "b" });
    expect(ids(result)).toEqual(["a", "b"]);
    await waitFor(() => expect(paginas()).toHaveLength(2));
    await act(async () => responder([banco.conversas[1]]));
    await waitFor(() => expect(ids(result)).toEqual(["b"]));
  });

  it("se uma releitura falhar, as conversas continuam na tela", async () => {
    const { result } = montar();
    await waitFor(() => expect(ids(result)).toEqual(["a", "b"]));
    responderCom(() => new Error("sem rede"));
    await act(async () => void (await result.current.lerDeNovo()));
    await waitFor(() => expect(result.current.erro).not.toBeNull());
    expect(ids(result)).toEqual(["a", "b"]);
  });
});

describe("a lista ao vivo", () => {
  /** A tela lida e o canal aberto, com o que mudou no meio já conferido. */
  async function aberta(filtro?: FiltroDeConversas) {
    const tela = montar(filtro);
    await waitFor(() => expect(tela.result.current.conversas).toBeDefined());
    await act(async () => canal("conversas:o1").entrar());
    await waitFor(() => expect(pedidosDe("buscar_conversas").some((p) => passo(p, "limit"))).toBe(true));
    return tela;
  }

  it("a conversa que recebeu mensagem sobe, com o contato que já estava nela, sem ler a lista de novo", async () => {
    const { result } = await aberta();
    await chegar(aviso(linha("b", 5, { unread_count: 1 })));
    await waitFor(() => expect(ids(result)).toEqual(["b", "a"]));
    expect(result.current.conversas![0]).toMatchObject({ unread_count: 1, contact: { first_name: "b" } });
    expect(paginas()).toHaveLength(1);
    expect(perguntas()).toEqual([]);
  });

  it("as de fora da lista vão juntas numa pergunta só, e entram com o contato", async () => {
    const { result } = await aberta();
    banco.conversas.push(linha("c", 8), linha("d", 9));
    await chegar(aviso(linha("c", 8)));
    await chegar(aviso(linha("d", 9)));
    await waitFor(() => expect(ids(result)).toEqual(["d", "c", "a", "b"]));
    expect(perguntas()).toEqual([["c", "d"]]);
    expect(result.current.conversas![0].contact).toMatchObject({ first_name: "d" });
    expect(paginas()).toHaveLength(1);
  });

  it("a que não cabe no filtro nem é perguntada", async () => {
    await aberta({ ...TODAS, conta: "n1" });
    await chegar(aviso(linha("c", 8, { channel_account_id: "n2" })));
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(perguntas()).toEqual([]);
  });

  it("a antiga, de depois do fim da página, espera a pessoa chegar lá", async () => {
    banco.conversas = Array.from({ length: 60 }, (_, i) => linha(`c${String(i).padStart(2, "0")}`, 100 - i));
    await aberta();
    // c55 mudou (a etiqueta, por exemplo), mas a última mensagem dela é mais velha que a última lida.
    await chegar(aviso({ ...banco.conversas[55], tags: ["vip"] }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 400))));
    expect(perguntas()).toEqual([]);
  });

  it("no Modo foco, a que passou para outra pessoa sai da lista", async () => {
    banco.conversas = [linha("a", 2, { assigned_to: "u1" }), linha("b", 1, { assigned_to: "u1" })];
    const { result } = await aberta({ ...TODAS, minhas: true });
    banco.conversas = [banco.conversas[1]];
    await chegar(aviso(linha("a", 2, { assigned_to: "u2" })));
    await waitFor(() => expect(ids(result)).toEqual(["b"]));
    expect(perguntas()).toEqual([["a"]]);
  });

  it("numa rajada grande, ler a lista de novo sai mais barato que perguntar uma a uma", async () => {
    await aberta();
    await act(async () => {
      for (let i = 0; i < 60; i++) canal("conversas:o1").avisar(aviso(linha(`nova${i}`, 10 + i)));
    });
    await waitFor(() => expect(paginas()).toHaveLength(2));
    expect(perguntas()).toEqual([]);
  });

  it("o que chegou entre a leitura e a abertura do canal também aparece", async () => {
    const { result } = montar();
    await waitFor(() => expect(ids(result)).toEqual(["a", "b"]));
    banco.conversas.push(linha("c", 8));
    await act(async () => canal("conversas:o1").entrar());
    await waitFor(() => expect(ids(result)).toEqual(["c", "a", "b"]));
  });

  it("depois de uma queda do canal, lê tudo de novo", async () => {
    await aberta();
    await act(async () => canal("conversas:o1").entrar());
    await waitFor(() => expect(paginas()).toHaveLength(2));
  });

  it("a conversa aberta ao lado muda junto", async () => {
    const { cliente } = await aberta();
    cliente.setQueryData(["conversation", "b"], linha("b", 1));
    await chegar(aviso(linha("b", 1, { status: "human_takeover" })));
    expect(cliente.getQueryData(["conversation", "b"])).toMatchObject({ status: "human_takeover", contact: { first_name: "b" } });
  });
});

describe("a contagem", () => {
  it("soma os números e diz quantos esperam por mim", async () => {
    responderCom(() => [
      { conta: "n1", canal: "whatsapp", total: "3", abertas: "2", minhas: "1", esperando_por_mim: "1" },
      { conta: null, canal: "instagram", total: "4", abertas: "4", minhas: "0", esperando_por_mim: "0" },
    ]);
    const { wrapper } = montar();
    const { result } = renderHook(() => useContagemDeConversas(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({
      abertas: 6, minhas: 1, esperandoPorMim: 1,
      porConta: [{ conta: "n1", canal: "whatsapp", total: 3, minhas: 1 }, { conta: null, canal: "instagram", total: 4, minhas: 0 }],
    }));
  });

  it("só é refeita quando a mudança mexe nela, e uma vez por rajada", async () => {
    const { wrapper, result } = montar();
    renderHook(() => useContagemDeConversas(), { wrapper });
    await waitFor(() => expect(ids(result)).toEqual(["a", "b"]));
    await waitFor(() => expect(pedidosDe("contar_conversas")).toHaveLength(1));
    vi.useFakeTimers();
    try {
      // Mais uma mensagem numa conversa que já esperava: nenhum número muda.
      await chegar(aviso(linha("a", 3, { unread_count: 2 })));
      await act(async () => void vi.advanceTimersByTime(2_000));
      expect(pedidosDe("contar_conversas")).toHaveLength(1);
      await chegar(aviso(linha("a", 4, { status: "human_takeover" })));
      await chegar(aviso(linha("b", 5, { status: "closed" })));
      await act(async () => void vi.advanceTimersByTime(2_000));
      expect(pedidosDe("contar_conversas")).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
