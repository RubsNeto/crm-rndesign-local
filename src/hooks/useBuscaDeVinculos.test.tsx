import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ordemForaDoSelect } from "@/test/ordemDaFuncao";
import {
  CHAVE_BUSCA_DE_CONTATOS,
  CHAVE_BUSCA_DE_EMPRESAS,
  palavrasDaBusca,
  textoDaBusca,
  useBuscaDeContatos,
  useBuscaDeEmpresas,
} from "./useBuscaDeVinculos";

const { banco, sessao } = vi.hoisted(() => ({
  sessao: { orgId: "org-1" as string | null },
  banco: {
    respostas: {} as Record<string, unknown>,
    /** Cada consulta: a tabela (ou a função do banco) e os passos, na ordem. */
    pedidos: [] as Array<{ tabela: string; args?: unknown; passos: Array<[string, ...unknown[]]> }>,
  },
}));

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => sessao.orgId }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = (tabela: string, args?: unknown) => {
    const pedido = { tabela, args, passos: [] as Array<[string, ...unknown[]]> };
    banco.pedidos.push(pedido);
    const elo: Record<string, unknown> = {};
    for (const metodo of ["select", "eq", "is", "or", "ilike", "order", "limit"]) {
      elo[metodo] = (...args: unknown[]) => {
        pedido.passos.push([metodo, ...args]);
        return elo;
      };
    }
    elo.then = (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) =>
      Promise.resolve(banco.respostas[tabela] ?? { data: [], error: null }).then(ok, falha);
    return elo;
  };
  return { supabase: { from: (tabela: string) => consulta(tabela), rpc: consulta } };
});

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

beforeEach(() => {
  sessao.orgId = "org-1";
  banco.respostas = {};
  banco.pedidos = [];
});

afterEach(() => {
  for (const p of banco.pedidos.filter((x) => x.args)) expect(ordemForaDoSelect(p.passos)).toEqual([]);
});

describe("ordemForaDoSelect", () => {
  it("acusa a coluna que a API recusaria, sem confundir com a da tabela ligada", () => {
    expect(ordemForaDoSelect([["select", "id, empresa:companies(id, created_at)"], ["order", "created_at"], ["order", "id"]])).toEqual(["created_at"]);
    expect(ordemForaDoSelect([["select", "*, empresa:companies(id)"], ["order", "created_at"]])).toEqual([]);
  });
});

describe("textoDaBusca", () => {
  it("tira vírgula e parênteses, que montariam outro filtro no .or", () => {
    expect(textoDaBusca("ana,id.eq.1")).toBe("ana id.eq.1");
    expect(textoDaBusca("x),owner.neq.(y")).toBe("x owner.neq. y");
    expect(textoDaBusca("(11) 99999-8888")).toBe("11 99999-8888");
  });

  it("tira o curinga do PostgREST, aspas e barra", () => {
    expect(textoDaBusca("a*b")).toBe("a b");
    expect(textoDaBusca('"ana"')).toBe("ana");
    expect(textoDaBusca("a\\b")).toBe("a b");
  });

  it("escapa % e _ para achar o caractere de verdade", () => {
    expect(textoDaBusca("joao_silva")).toBe("joao\\_silva");
    expect(textoDaBusca("50%")).toBe("50\\%");
    expect(textoDaBusca("%")).toBe("\\%");
  });

  it("junta espaços, apara e corta texto longo", () => {
    expect(textoDaBusca("  Ana   Souza  ")).toBe("Ana Souza");
    expect(textoDaBusca("")).toBe("");
    expect(textoDaBusca(" , ( ) ")).toBe("");
    expect(textoDaBusca("a".repeat(200))).toHaveLength(80);
  });

  it("o corte vem antes do escape, para não deixar barra solta no fim", () => {
    const seguro = textoDaBusca(`${"a".repeat(79)}_`);
    expect(seguro.endsWith("\\_")).toBe(true);
  });

  it("nada que monte filtro sobra no resultado", () => {
    const seguro = textoDaBusca('a,b(c)d*e"f\\g%h_i');
    expect(seguro).not.toMatch(/[,()*"]/);
    // Toda barra que sobra escapa um % ou _.
    expect(seguro.replace(/\\[%_]/g, "")).not.toContain("\\");
  });
});

describe("palavrasDaBusca", () => {
  it("separa as palavras e para em 5", () => {
    expect(palavrasDaBusca("Ana Souza")).toEqual(["Ana", "Souza"]);
    expect(palavrasDaBusca("")).toEqual([]);
    expect(palavrasDaBusca("a b c d e f g")).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("useBuscaDeContatos", () => {
  it("texto vazio traz os 20 mais recentes, pela função do banco", async () => {
    banco.respostas.buscar_contatos = {
      data: [
        { id: "c1", first_name: "Ana", last_name: "Souza", email: "ana@x.com", phone: null, company_id: "e1", company: { id: "e1", name: "Acme" } },
        { id: "c2", first_name: "Bia", last_name: null, email: null, phone: "11999", company_id: null },
        { id: "c3", first_name: "Caio", last_name: null, email: null, phone: null, whatsapp_phone: "5511988887777", company_id: null },
      ],
      error: null,
    };
    const { wrapper } = montar();
    const { result } = renderHook(() => useBuscaDeContatos(""), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual([
      { id: "c1", nome: "Ana Souza", detalhe: "ana@x.com", company_id: "e1", empresa: { id: "e1", nome: "Acme" } },
      { id: "c2", nome: "Bia", detalhe: "11999", company_id: null, empresa: null },
      { id: "c3", nome: "Caio", detalhe: "5511988887777", company_id: null, empresa: null },
    ]);
    const [pedido] = banco.pedidos;
    expect(pedido.tabela).toBe("buscar_contatos");
    expect(pedido.args).toEqual({});
    expect(pedido.passos[0]).toEqual([
      "select",
      "id, first_name, last_name, email, phone, whatsapp_phone, company_id, created_at, company:companies(id, name)",
    ]);
    expect(pedido.passos).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(pedido.passos).toContainEqual(["limit", 20]);
  });

  it("com texto, manda o texto como foi escrito (o banco trata acento e telefone) e ordena pelo nome", async () => {
    const { wrapper } = montar();
    const { result } = renderHook(() => useBuscaDeContatos("  joão   (11) 9999-8888 "), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(banco.pedidos[0].args).toEqual({ p_busca: "joão (11) 9999-8888" });
    expect(banco.pedidos[0].passos).toContainEqual(["order", "first_name", { ascending: true }]);
  });

  it("para e-mail, só quem tem e-mail, e o limite é o de quem chama", async () => {
    const { wrapper } = montar();
    const { result } = renderHook(() => useBuscaDeContatos("ana", { comEmail: true, limite: 100 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(banco.pedidos[0].args).toEqual({ p_busca: "ana", p_com_email: true });
    expect(banco.pedidos[0].passos).toContainEqual(["limit", 100]);
  });

  it("sem org não consulta", () => {
    sessao.orgId = null;
    const { wrapper } = montar();
    renderHook(() => useBuscaDeContatos("ana"), { wrapper });
    expect(banco.pedidos).toHaveLength(0);
  });

  it("a chave começa pelo prefixo e pela org, e o espaço a mais não faz outra consulta", async () => {
    const { wrapper, queryClient } = montar();
    const { result, rerender } = renderHook(({ texto }) => useBuscaDeContatos(texto), {
      wrapper,
      initialProps: { texto: " ana_ " },
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ texto: "ana_" });
    expect(banco.pedidos).toHaveLength(1);
    const consultas = queryClient.getQueryCache().findAll({ queryKey: [CHAVE_BUSCA_DE_CONTATOS, "org-1"] });
    expect(consultas.map((c) => c.queryKey)).toEqual([[CHAVE_BUSCA_DE_CONTATOS, "org-1", "ana_", false, 20]]);
  });

  it("trocar o texto e trocar a org fazem pedido novo", async () => {
    const { wrapper } = montar();
    const { result, rerender } = renderHook(({ texto }) => useBuscaDeContatos(texto), {
      wrapper,
      initialProps: { texto: "ana" },
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(banco.pedidos).toHaveLength(1);

    rerender({ texto: "bia" });
    await waitFor(() => expect(banco.pedidos).toHaveLength(2));

    sessao.orgId = "org-2";
    rerender({ texto: "bia" });
    await waitFor(() => expect(banco.pedidos).toHaveLength(3));
  });

  it("enquanto a nova lista chega, mostra a anterior só se for da mesma org", async () => {
    let soltar: () => void = () => {};
    banco.respostas.buscar_contatos = { data: [{ id: "c1", first_name: "Ana", last_name: null, email: null, phone: null, company_id: null }], error: null };
    const { wrapper } = montar();
    const { result, rerender } = renderHook(({ texto }) => useBuscaDeContatos(texto), {
      wrapper,
      initialProps: { texto: "ana" },
    });
    await waitFor(() => expect(result.current.data).toHaveLength(1));

    // A próxima resposta só chega quando o teste mandar.
    banco.respostas.buscar_contatos = new Promise((ok) => {
      soltar = () => ok({ data: [], error: null });
    });
    rerender({ texto: "an" });
    await waitFor(() => expect(banco.pedidos).toHaveLength(2));
    expect(result.current.data).toHaveLength(1);

    sessao.orgId = "org-2";
    rerender({ texto: "an" });
    await waitFor(() => expect(banco.pedidos).toHaveLength(3));
    expect(result.current.data).toBeUndefined();
    soltar();
  });

  it("erro do banco vira erro da busca", async () => {
    banco.respostas.buscar_contatos = { data: null, error: new Error("falhou") };
    const { wrapper } = montar();
    const { result } = renderHook(() => useBuscaDeContatos(""), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useBuscaDeEmpresas", () => {
  it("texto vazio traz as 20 mais recentes da org", async () => {
    banco.respostas.companies = { data: [{ id: "e1", name: "Acme", domain: "acme.com" }], error: null };
    const { wrapper } = montar();
    const { result } = renderHook(() => useBuscaDeEmpresas(""), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual([{ id: "e1", nome: "Acme", detalhe: "acme.com" }]);
    const [pedido] = banco.pedidos;
    expect(pedido.tabela).toBe("companies");
    expect(pedido.passos).toContainEqual(["eq", "org_id", "org-1"]);
    expect(pedido.passos).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(pedido.passos).toContainEqual(["limit", 20]);
    expect(pedido.passos.some(([m]) => m === "ilike")).toBe(false);
  });

  it("com texto, cada palavra precisa estar no nome, já escapada", async () => {
    const { wrapper, queryClient } = montar();
    const { result } = renderHook(() => useBuscaDeEmpresas("acme 50%"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const ilikes = banco.pedidos[0].passos.filter(([m]) => m === "ilike");
    expect(ilikes).toEqual([
      ["ilike", "name", "%acme%"],
      ["ilike", "name", "%50\\%%"],
    ]);
    expect(banco.pedidos[0].passos).toContainEqual(["order", "name", { ascending: true }]);
    expect(queryClient.getQueryCache().findAll({ queryKey: [CHAVE_BUSCA_DE_EMPRESAS] })).toHaveLength(1);
  });
});
