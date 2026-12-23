import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ordemForaDoSelect } from "@/test/ordemDaFuncao";
import {
  CONTATOS_POR_PAGINA, SEM_RESPONSAVEL, lerListaInteira, useContagemDeContatos, useFicarComOContato, useIdsDaLista,
  useListaDeContatos, usePassarContatos, type FiltroDeContatos,
} from "./useListaDeContatos";

type Passo = [string, ...unknown[]];
type Pedido = { nome: string; args?: Record<string, unknown>; passos: Passo[] };

const { banco, sessao } = vi.hoisted(() => ({
  sessao: { orgId: "org-1" as string | null },
  banco: {
    /** Os contatos que a busca devolve, na ordem do servidor. */
    achados: [] as { id: string }[],
    respostas: {} as Record<string, { data: unknown; error: unknown }>,
    pedidos: [] as Pedido[],
  },
}));

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => sessao.orgId }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (nome: string, args?: Record<string, unknown>) => {
    const pedido: Pedido = { nome, args, passos: [] };
    banco.pedidos.push(pedido);
    const elo: Record<string, unknown> = {};
    for (const metodo of ["select", "order", "range", "abortSignal", "update", "eq", "is"]) {
      elo[metodo] = (...a: unknown[]) => {
        pedido.passos.push([metodo, ...a]);
        return elo;
      };
    }
    elo.then = (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => {
      const faixa = pedido.passos.find(([m]) => m === "range");
      const resposta = banco.respostas[nome] ?? {
        data: faixa ? banco.achados.slice(Number(faixa[1]), Number(faixa[2]) + 1) : banco.achados, error: null,
      };
      return Promise.resolve(resposta).then(ok, falha);
    };
    return elo;
  };
  const canal = { on: () => canal, subscribe: () => canal };
  return {
    supabase: { rpc: consulta, from: (t: string) => consulta(t), channel: () => canal, removeChannel: () => undefined },
  };
});

const TUDO: FiltroDeContatos = { busca: "", status: null, responsavel: null, ordem: "recentes" };
const contatos = (n: number, de = 0) => Array.from({ length: n }, (_, i) => ({ id: `c${de + i}` }));
const ordens = (p: Pedido) => p.passos.filter(([m]) => m === "order").map(([, ...a]) => a);

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

beforeEach(() => {
  sessao.orgId = "org-1";
  banco.achados = [];
  banco.respostas = {};
  banco.pedidos = [];
});

afterEach(() => {
  for (const p of banco.pedidos) expect(ordemForaDoSelect(p.passos)).toEqual([]);
});

describe("useListaDeContatos", () => {
  it("lê uma página por vez e para quando a base acaba", async () => {
    banco.achados = contatos(CONTATOS_POR_PAGINA + 5);
    const { result } = renderHook(() => useListaDeContatos(TUDO), { wrapper: montar().wrapper });
    await waitFor(() => expect(result.current.contatos).toHaveLength(CONTATOS_POR_PAGINA));
    expect(result.current.hasNextPage).toBe(true);
    expect(banco.pedidos[0].passos).toContainEqual(["range", 0, CONTATOS_POR_PAGINA - 1]);

    await act(async () => void (await result.current.fetchNextPage()));
    await waitFor(() => expect(result.current.contatos).toHaveLength(CONTATOS_POR_PAGINA + 5));
    expect(banco.pedidos[1].passos).toContainEqual(["range", CONTATOS_POR_PAGINA, 2 * CONTATOS_POR_PAGINA - 1]);
    expect(result.current.hasNextPage).toBe(false);
  });

  it("contato que chega entre uma página e outra não aparece duas vezes", async () => {
    banco.achados = contatos(CONTATOS_POR_PAGINA + 1);
    const { result } = renderHook(() => useListaDeContatos(TUDO), { wrapper: montar().wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    // Um contato novo no topo empurra todos: o último da primeira página volta no começo da segunda.
    banco.achados = [{ id: "novo" }, ...banco.achados];
    await act(async () => void (await result.current.fetchNextPage()));
    await waitFor(() => expect(result.current.isFetchingNextPage).toBe(false));
    const ids = result.current.contatos!.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("a busca e os filtros vão para a função do banco, e só os que foram usados", async () => {
    const { wrapper } = montar();
    const ler = async (filtro: FiltroDeContatos) => {
      const { result } = renderHook(() => useListaDeContatos(filtro), { wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      return banco.pedidos.at(-1)!;
    };
    expect(await ler(TUDO)).toMatchObject({ nome: "buscar_contatos", args: {} });
    expect((await ler({ busca: " joão ", status: "lead", responsavel: "u2", ordem: "recentes" })).args)
      .toEqual({ p_busca: "joão", p_status: "lead", p_responsavel: "u2" });
    expect((await ler({ ...TUDO, responsavel: SEM_RESPONSAVEL })).args).toEqual({ p_sem_responsavel: true });
  });

  it("a ordem é estável: o id desempata, para uma página não repetir nem pular ninguém", async () => {
    const { wrapper } = montar();
    const recentes = renderHook(() => useListaDeContatos(TUDO), { wrapper });
    await waitFor(() => expect(recentes.result.current.isSuccess).toBe(true));
    expect(ordens(banco.pedidos.at(-1)!)).toEqual([["created_at", { ascending: false }], ["id"]]);

    const porPontos = renderHook(() => useListaDeContatos({ ...TUDO, ordem: "pontuacao" }), { wrapper });
    await waitFor(() => expect(porPontos.result.current.isSuccess).toBe(true));
    expect(ordens(banco.pedidos.at(-1)!)).toEqual([["lead_score", { ascending: false }], ["first_name"], ["last_name"], ["id"]]);
  });

  it("enquanto o filtro novo não chega, fica a lista de antes, mas nunca a de outra empresa", async () => {
    banco.achados = contatos(1);
    const { wrapper } = montar();
    const { result, rerender } = renderHook(({ filtro }) => useListaDeContatos(filtro), {
      wrapper, initialProps: { filtro: TUDO },
    });
    await waitFor(() => expect(result.current.contatos).toHaveLength(1));
    rerender({ filtro: { ...TUDO, busca: "ana" } });
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.contatos).toHaveLength(1);
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    sessao.orgId = "org-2";
    rerender({ filtro: { ...TUDO, busca: "ana" } });
    expect(result.current.contatos).toBeUndefined();
  });

  it("sem empresa carregada, não consulta", () => {
    sessao.orgId = null;
    renderHook(() => useListaDeContatos(TUDO), { wrapper: montar().wrapper });
    expect(banco.pedidos).toHaveLength(0);
  });
});

describe("useContagemDeContatos", () => {
  it("soma o total e deixa em zero o status sem ninguém", async () => {
    banco.respostas.contar_contatos = { data: [{ status: "lead", total: 1200 }, { status: "customer", total: 34 }], error: null };
    const { result } = renderHook(() => useContagemDeContatos("u2"), { wrapper: montar().wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ lead: 1200, prospect: 0, customer: 34, churned: 0, total: 1234 }));
    expect(banco.pedidos[0].args).toEqual({ p_responsavel: "u2" });
  });
});

describe("a lista inteira do filtro", () => {
  it("exportar lê todas as páginas de 1.000", async () => {
    banco.achados = contatos(1003);
    expect(await lerListaInteira({ ...TUDO, status: "lead" })).toHaveLength(1003);
    expect(banco.pedidos.map((p) => p.passos.find(([m]) => m === "range"))).toEqual([["range", 0, 999], ["range", 1000, 1999]]);
    expect(banco.pedidos.every((p) => p.args?.p_status === "lead")).toBe(true);
  });

  it("passar a lista lê só os ids, e só com a janela aberta", async () => {
    banco.achados = contatos(3);
    const { result, rerender } = renderHook(({ ligado }) => useIdsDaLista(TUDO, ligado), {
      wrapper: montar().wrapper, initialProps: { ligado: false },
    });
    expect(banco.pedidos).toHaveLength(0);
    rerender({ ligado: true });
    await waitFor(() => expect(result.current.data).toEqual(["c0", "c1", "c2"]));
    expect(banco.pedidos[0].passos[0]).toEqual(["select", "id"]);
  });
});

describe("usePassarContatos e useFicarComOContato", () => {
  // O que é lido de novo depois: useContacts.gravar.test.tsx.
  it("passar vai por uma função só", async () => {
    banco.respostas.passar_contatos = { data: 2, error: null };
    const { result } = renderHook(() => usePassarContatos(), { wrapper: montar().wrapper });
    expect(await act(() => result.current.mutateAsync({ ids: ["a", "b"], para: null }))).toBe(2);
    expect(banco.pedidos).toEqual([{ nome: "passar_contatos", args: { p_contatos: ["a", "b"], p_para: null }, passos: [] }]);
  });

  it("ficar com o cliente só grava se ele ainda não é de ninguém", async () => {
    banco.respostas.contacts = { data: [{ id: "c1" }], error: null };
    const { result } = renderHook(() => useFicarComOContato(), { wrapper: montar().wrapper });
    await act(() => result.current.mutateAsync({ contato: "c1", eu: "u1" }));
    expect(banco.pedidos[0].passos[0]).toEqual(["update", expect.objectContaining({ owner_id: "u1" })]);
    expect(banco.pedidos[0].passos).toContainEqual(["is", "owner_id", null]);
  });

  it("se outra pessoa chegou antes, diz isso em vez de fingir que deu certo", async () => {
    banco.respostas.contacts = { data: [], error: null };
    const { result } = renderHook(() => useFicarComOContato(), { wrapper: montar().wrapper });
    let erro: unknown;
    await act(() => result.current.mutateAsync({ contato: "c1", eu: "u1" }).catch((e) => void (erro = e)));
    expect(erro).toEqual(new Error("Outra pessoa já ficou com este cliente."));
  });
});
