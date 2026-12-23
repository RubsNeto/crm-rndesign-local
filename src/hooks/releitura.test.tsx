import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useActivities, useCreateActivity } from "@/hooks/useActivities";
import { useBuscaDeContatos, useBuscaDeEmpresas } from "@/hooks/useBuscaDeVinculos";
import {
  useCompanies, useCompany, useCompanyContacts, useCompanyDeals, useCreateCompany, useDeleteCompany, useUpdateCompany,
} from "@/hooks/useCompanies";
import { useAutomationLogs, useAutomations } from "@/hooks/useAutomations";
import { useContactTimeline } from "@/hooks/useContactTimeline";
import { useAiForecast } from "@/hooks/useDealPrediction";
import { useDealProducts, useRemoveDealProduct } from "@/hooks/useDealProducts";
import { useCreateDeal, useDeal, useDeals, useDeleteDeal, useUpdateDeal } from "@/hooks/useDeals";
import { useDealTimeline } from "@/hooks/useDealTimeline";
import { useClientMemory } from "@/hooks/useClientMemory";
import { useEmailConnection } from "@/hooks/useEmailConnection";
import { useEmailThreads, useThreadEmails } from "@/hooks/useEmails";
import { useErpLogs } from "@/hooks/useErpIntegration";
import { useGmailQueCaiu } from "@/hooks/useGmailQueCaiu";
import { useProductMetrics, useProducts } from "@/hooks/useProducts";
import { useDefinicoesDeCampos } from "@/hooks/useCamposPersonalizados";
import { useContactSources } from "@/hooks/useContactSources";
import { useCrmConnections } from "@/hooks/useCrmConnections";
import { useImports, useUndoImport } from "@/hooks/useImportacao";
import { useDeleteTag, useTags } from "@/hooks/useTags";
import { useVoiceCampaigns } from "@/hooks/useVoz";
import { telasDaEmpresa, telasDaImportacao, telasDoNegocio } from "@/lib/releitura";
import { filtro, servidor } from "@/test/supabaseDeTeste";

/** O app guarda tudo e não relê sozinho (App.tsx): aqui se prova que cada tela volta com o dado novo. */

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { org_id: "org-1" } }) }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;

beforeEach(() => {
  servidor.zerar();
  servidor.responder = (p) => ({ id: filtro(p, "eq", "id") ?? "novo" });
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
});

type Leitura = [nome: string, usar: () => { isSuccess: boolean; isFetching: boolean }];

/** Abre a tela, espera a leitura e devolve quantos pedidos ela fez. */
async function abrir(usar: Leitura[1]) {
  const antes = servidor.pedidos.length;
  const tela = renderHook(usar, { wrapper });
  await waitFor(() => expect(tela.result.current.isSuccess && !tela.result.current.isFetching).toBe(true));
  const pedidos = servidor.pedidos.length - antes;
  tela.unmount();
  return pedidos;
}

describe("o que muda sem esta tela saber é lido de novo ao abrir", () => {
  const SEMPRE: Leitura[] = [
    ["o negócio aberto", () => useDeal("d1")],
    ["os contatos da empresa", () => useCompanyContacts("e1")],
    ["os negócios da empresa", () => useCompanyDeals("e1")],
    ["as tarefas", () => useActivities()],
    ["o histórico do contato", () => useContactTimeline("c1")],
    ["o histórico do negócio", () => useDealTimeline("d1")],
    ["os números de Produtos", () => useProductMetrics()],
    ["a previsão da IA no painel", () => useAiForecast()],
    ["a caixa de e-mail", () => useEmailThreads()],
    ["a conversa de e-mail", () => useThreadEmails("t1")],
    ["as automações, com as execuções de cada uma", () => useAutomations()],
    ["o histórico de uma automação", () => useAutomationLogs("a1")],
    ["as campanhas de voz", () => useVoiceCampaigns()],
    ["o que a IA sabe do contato", () => useClientMemory("c1")],
    ["o histórico do ERP", () => useErpLogs()],
    ["a conta do Gmail, que o servidor desliga", () => useEmailConnection()],
    ["a conta do Gmail que caiu", () => useGmailQueCaiu(false)],
  ];
  it.each(SEMPRE)("%s", async (_nome, usar) => {
    expect(await abrir(usar)).toBeGreaterThan(0);
    expect(await abrir(usar)).toBeGreaterThan(0);
  });

  it("o histórico da automação, fechado e aberto na mesma tela (a janela não desmonta)", async () => {
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useAutomationLogs(id), { wrapper, initialProps: { id: "a1" as string | null } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ id: null });
    servidor.pedidos.length = 0;
    rerender({ id: "a1" });
    await waitFor(() => expect(servidor.pedidos).toHaveLength(1));
  });
});

describe("o que só muda por aqui é lido de novo ao abrir se uma gravação marcou", () => {
  const MARCADA: Leitura[] = [
    ["a lista de empresas", () => useCompanies()],
    ["a empresa aberta", () => useCompany("e1")],
    ["a busca de contato dos formulários", () => useBuscaDeContatos("")],
    ["a busca de empresa dos formulários", () => useBuscaDeEmpresas("")],
    ["os produtos", () => useProducts()],
    ["os produtos do negócio", () => useDealProducts("d1")],
    ["as importações", () => useImports()],
    ["as conexões com outro CRM", () => useCrmConnections()],
    ["as etiquetas", () => useTags()],
    ["os campos personalizados", () => useDefinicoesDeCampos("deal")],
    ["as origens dos contatos", () => useContactSources()],
  ];
  it.each(MARCADA)("%s", async (_nome, usar) => {
    expect(await abrir(usar)).toBeGreaterThan(0);
    // Nada mudou: volta do cache, sem ir ao banco.
    expect(await abrir(usar)).toBe(0);
    await act(async () => { await cliente.invalidateQueries(); });
    expect(await abrir(usar)).toBeGreaterThan(0);
  });
});

describe("quem grava marca as outras telas", () => {
  type Gravacao = { mutateAsync: (entrada: never) => Promise<unknown> };
  const GRAVACOES: [nome: string, usar: () => Gravacao, entrada: unknown, chaves: QueryKey[]][] = [
    ["criar negócio", () => useCreateDeal(), { title: "A" }, telasDoNegocio("org-1")],
    ["editar negócio", () => useUpdateDeal(), { id: "d1", title: "B" }, telasDoNegocio("org-1", "d1")],
    ["excluir negócio", () => useDeleteDeal(), "d1", telasDoNegocio("org-1")],
    ["mexer nos produtos do negócio", () => useRemoveDealProduct(), { id: "i1", dealId: "d1" },
      [["deal-products", "d1"], ...telasDoNegocio("org-1", "d1")]],
    ["criar empresa", () => useCreateCompany(), { name: "A" }, telasDaEmpresa("org-1")],
    ["editar empresa", () => useUpdateCompany(), { id: "e1", name: "B" }, telasDaEmpresa("org-1", "e1")],
    ["excluir empresa", () => useDeleteCompany(), "e1", telasDaEmpresa("org-1")],
    ["criar tarefa", () => useCreateActivity(), { subject: "Ligar", type: "task", contact_id: "c1", deal_id: "d1" },
      [["activities", "org-1"], ["deal_timeline", "d1"], ["contact_timeline", "c1"]]],
    ["desfazer uma importação", () => useUndoImport(), "i1", telasDaImportacao("org-1")],
    ["excluir etiqueta", () => useDeleteTag(), "t1", [["tags", "org-1"], ["contacts", "org-1"], ["contact"]]],
  ];
  it.each(GRAVACOES)("%s", async (_nome, usar, entrada, chaves) => {
    servidor.responder = () => ({ id: "e1", contact_id: "c1", deal_id: "d1" });
    // Uma leitura guardada de cada chave, como se a tela tivesse sido aberta antes.
    const guardadas = chaves.map((c) => [...c, "guardada"]);
    for (const chave of guardadas) cliente.setQueryData(chave, "antes");
    const { result } = renderHook(usar, { wrapper });
    await act(async () => { await result.current.mutateAsync(entrada as never); });
    const semMarca = guardadas.filter((c) => !cliente.getQueryState(c)?.isInvalidated).map((c) => c[0]);
    expect(semMarca).toEqual([]);
  });

  it("desfazer que volta com erro também relê: o banco pode ter apagado antes de a resposta se perder", async () => {
    servidor.chamar = () => new Error("rede");
    cliente.setQueryData(["contacts", "org-1", "lista"], "antes");
    const { result } = renderHook(() => useUndoImport(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync("i1")).rejects.toMatchObject({ message: "rede" }); });
    expect(cliente.getQueryState(["contacts", "org-1", "lista"])?.isInvalidated).toBe(true);
  });

  it("salvar o negócio só termina com a lista já relida (o botão não volta com o dado antigo)", async () => {
    let titulo = "Antes";
    servidor.responder = async (p) => {
      if (p.acao === "update") { titulo = (p.dados as { title: string }).title; return [{ id: "d1" }]; }
      const lido = titulo;
      await new Promise((r) => setTimeout(r, 30));
      return [{ id: "d1", title: lido }];
    };
    const { result } = renderHook(() => ({ lista: useDeals(), salvar: useUpdateDeal() }), { wrapper });
    await waitFor(() => expect(result.current.lista.data?.[0].title).toBe("Antes"));
    await act(async () => { await result.current.salvar.mutateAsync({ id: "d1", title: "Depois" }); });
    expect(cliente.getQueryData<{ title: string }[]>(["deals", "org-1"])?.[0].title).toBe("Depois");
  });
});

describe("a empresa que não existe mais", () => {
  it("volta vazia, sem erro (o link antigo da tarefa)", async () => {
    servidor.responder = () => [];
    const { result } = renderHook(() => useCompany("e9"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});

describe("o contato que não existe mais", () => {
  it("a memória dele volta vazia, sem erro (SEG-16)", async () => {
    servidor.responder = () => [];
    const { result } = renderHook(() => useClientMemory("c9"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.lead_state).toEqual({});
  });
});

describe("a conta do Gmail que o Google deixou de aceitar (INT-9)", () => {
  it("é a da pessoa, desligada pelo servidor; quem desconectou por vontade não entra", async () => {
    servidor.responder = () => [{ email: "eu@empresa.com" }];
    const { result } = renderHook(() => useGmailQueCaiu(false), { wrapper });
    await waitFor(() => expect(result.current.data).toBe("eu@empresa.com"));
    const [p] = servidor.pedidos;
    expect([p.tabela, p.colunas]).toEqual(["email_connections", "email"]);
    for (const f of [["org_id", "org-1"], ["user_id", "u1"], ["is_active", false], ["token_expiry", "1970-01-01T00:00:00Z"]]) {
      expect(p.filtros).toContainEqual(["eq", ...f]);
    }
  });

  it("com a conta funcionando, nem pergunta", async () => {
    renderHook(() => useGmailQueCaiu(true), { wrapper });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(servidor.pedidos).toEqual([]);
  });
});

describe("a previsão da IA no painel", () => {
  it("conta todos os negócios em aberto, e não só os 1.000 primeiros", async () => {
    servidor.responder = () => Array.from({ length: 1003 }, (_, i) => ({ value: 10, ai_close_probability: i < 1001 ? 50 : null }));
    const { result } = renderHook(() => useAiForecast(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ weighted: 5005, covered: 1001, open: 1003 });
  });
});
