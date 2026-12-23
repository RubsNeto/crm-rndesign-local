import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useServicos } from "./servicos";

/**
 * A ligação entre a leitura da chave (`useTemChaveDaIA`) e a atendente
 * (`chave.tem`): sem ela, a conversa nunca ofereceria "colocar a chave". Os
 * outros hooks são de mentira; só a leitura da chave importa aqui.
 */
const { leitura, importar } = vi.hoisted(() => ({
  leitura: { data: undefined as boolean | undefined },
  importar: { faqs: vi.fn(), objecoes: vi.fn() },
}));

vi.mock("@/hooks/useChaveDaIA", () => ({ useTemChaveDaIA: () => ({ data: leitura.data, isLoading: leitura.data === undefined }) }));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useAIConfig", () => ({
  useAIConfig: () => ({ data: null }),
  useImportFAQs: () => ({ mutateAsync: importar.faqs }),
  useImportObjections: () => ({ mutateAsync: importar.objecoes }),
  useUpsertAIConfig: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/useGenerateSystemPrompt", () => ({ useGenerateSystemPrompt: () => ({ mutateAsync: vi.fn() }) }));
vi.mock("@/hooks/useSetup", () => ({
  acrescentarMotivosDePerda: vi.fn(),
  useApplyPipeline: () => ({ mutateAsync: vi.fn() }),
  useOrganization: () => ({ data: { id: "org-1" } }),
  useUpdateOrganization: () => ({ mutateAsync: vi.fn() }),
}));

const envolver = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe("useServicos: a base de conhecimento não repete o que já tem (ENT-5)", () => {
  const FAQS = [{ question: "Dói?", answer: "Não." }, { question: "Qual é o preço?", answer: "Depende." }, { question: "dói", answer: "Nada." }];
  const OBJECOES = [{ objection: "Está caro.", response: "Parcelamos." }, { objection: "Vou pensar", response: "Claro." }];
  const atendente = () => renderHook(() => useServicos({ pedirChave: vi.fn() }), { wrapper: envolver }).result.current.atendente;
  let naBase: Record<string, unknown[]>;

  beforeEach(() => {
    servidor.zerar();
    importar.faqs.mockReset();
    importar.objecoes.mockReset();
    naBase = {};
    servidor.responder = (p) => naBase[p.tabela] ?? [];
  });

  it("base vazia: entra tudo, menos a repetida dentro da própria lista", async () => {
    expect(await atendente().importarFaqs(FAQS, true)).toBe(2);
    expect(importar.faqs).toHaveBeenCalledWith([FAQS[0], FAQS[1]]);
    expect(await atendente().importarObjecoes(OBJECOES, true)).toBe(2);
    expect(importar.objecoes).toHaveBeenCalledWith(OBJECOES);
  });

  it("tentar de novo: só o que falta, sem olhar acento, caixa e pontuação", async () => {
    naBase = { ai_knowledge_faqs: [{ question: "DOI" }], ai_knowledge_objections: [{ objection: "esta caro" }] };
    expect(await atendente().importarFaqs(FAQS, false)).toBe(1);
    expect(importar.faqs).toHaveBeenCalledWith([FAQS[1]]);
    expect(await atendente().importarObjecoes(OBJECOES, false)).toBe(1);
    expect(importar.objecoes).toHaveBeenCalledWith([OBJECOES[1]]);
    naBase = { ai_knowledge_faqs: FAQS };
    expect(await atendente().importarFaqs(FAQS, false)).toBe(0);
    expect(importar.faqs).toHaveBeenCalledTimes(1);
  });

  it("reescrita com a base já montada: nada entra", async () => {
    naBase = { ai_knowledge_faqs: [{ question: "Abrem aos sábados?" }], ai_knowledge_objections: [{ objection: "É longe" }] };
    expect(await atendente().importarFaqs(FAQS, true)).toBe(0);
    expect(await atendente().importarObjecoes(OBJECOES, true)).toBe(0);
    expect(importar.faqs).not.toHaveBeenCalled();
    expect(importar.objecoes).not.toHaveBeenCalled();
  });

  it("não conseguir ler a atendente guardada é erro, e não 'não tem'", async () => {
    servidor.responder = () => new Error("caiu a rede");
    await expect(atendente().configExistente()).rejects.toMatchObject({ message: "caiu a rede" });
    servidor.responder = () => [];
    expect(await atendente().configExistente()).toBeNull();
  });

  it("sem conseguir ler a base, não insere às cegas", async () => {
    servidor.responder = () => new Error("caiu a rede");
    await expect(atendente().importarFaqs(FAQS, false)).rejects.toThrow("caiu a rede");
    await expect(atendente().importarObjecoes(OBJECOES, false)).rejects.toThrow("caiu a rede");
    expect(importar.faqs).not.toHaveBeenCalled();
    expect(importar.objecoes).not.toHaveBeenCalled();
  });
});

describe("useServicos: chave.tem() segue a leitura da chave", () => {
  it("sem saber, sem chave e com chave; e muda depois da releitura, no mesmo objeto", () => {
    leitura.data = undefined;
    const { result, rerender } = renderHook(() => useServicos({ pedirChave: vi.fn() }), { wrapper: envolver });
    const servicos = result.current;
    // Ainda lendo: não se sabe (a atendente trata como "não tem").
    expect(servicos.chave.tem()).toBeNull();

    leitura.data = false;
    rerender();
    expect(servicos.chave.tem()).toBe(false);

    // A releitura depois de guardar a chave: o mesmo objeto já responde "tem".
    leitura.data = true;
    rerender();
    expect(result.current).toBe(servicos);
    expect(servicos.chave.tem()).toBe(true);

    leitura.data = false;
    rerender();
    expect(servicos.chave.tem()).toBe(false);
  });
});
