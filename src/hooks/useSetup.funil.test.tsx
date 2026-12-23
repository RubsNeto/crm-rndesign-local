import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useApplyPipeline } from "./useSetup";

/** Aplicar o funil do setup: a leitura que falha não pode virar "a empresa ainda não tem nada" (TRV-9). */
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const NEGADO = new Error("permission denied for table deals");
const LIDO = {
  deals: 0 as unknown,
  pipelines: [{ id: "f1" }] as unknown,
  pipeline_stages: [{ id: "e1", order: 0 }] as unknown,
  loss_reasons: [{ label: "Preço" }] as unknown,
};

function servir(leituras: Partial<typeof LIDO>) {
  const lido: Record<string, unknown> = { ...LIDO, ...leituras };
  servidor.responder = (p) => (p.acao === "select" ? lido[p.tabela] : [{ id: "novo" }]);
}

async function aplicar() {
  const cliente = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useApplyPipeline(), { wrapper });
  let erro: unknown;
  await act(async () => {
    await result.current.mutateAsync({ stages: ["Novo", "Proposta"], lossReasons: ["Preço", "Prazo"] }).catch((e) => { erro = e; });
  });
  return erro;
}
const escritas = () => servidor.pedidos.filter((p) => p.acao !== "select").map((p) => `${p.acao} ${p.tabela}`);

beforeEach(() => servidor.zerar());

describe("aplicar o funil do setup", () => {
  it.each<[string, Partial<typeof LIDO>, string]>([
    ["a contagem de negócios", { deals: NEGADO }, NEGADO.message],
    ["a contagem, que voltou sem número", { deals: [] }, "Não foi possível conferir os negócios. Tente de novo."],
    ["o funil", { pipelines: NEGADO }, NEGADO.message],
    ["as etapas", { pipeline_stages: NEGADO }, NEGADO.message],
  ])("sem ler %s, nada é gravado nem apagado, e o erro diz o que houve", async (_nome, leituras, mensagem) => {
    servir(leituras);
    expect(await aplicar()).toMatchObject({ message: mensagem });
    expect(escritas()).toEqual([]);
  });

  it("sem negócios, as etapas são trocadas", async () => {
    servir({});
    expect(await aplicar()).toBeUndefined();
    expect(escritas()).toEqual(["delete pipeline_stages", "insert pipeline_stages", "insert loss_reasons"]);
  });

  it("com negócios, as etapas mudam de nome e nenhuma é apagada", async () => {
    servir({ deals: 3 });
    expect(await aplicar()).toBeUndefined();
    expect(escritas()).toEqual(["update pipeline_stages", "insert pipeline_stages", "insert loss_reasons"]);
  });

  it("motivos de perda: entra só o que falta e, sem ler os que existem, nenhum", async () => {
    servir({});
    await aplicar();
    expect(servidor.gravados("loss_reasons")).toEqual([[{ org_id: "org-1", label: "Prazo", order: 1 }]]);
    servidor.pedidos.length = 0;
    servir({ loss_reasons: NEGADO });
    expect(await aplicar()).toBeTruthy();
    expect(servidor.gravados("loss_reasons")).toEqual([]);
  });
});
