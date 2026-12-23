import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Estáveis como o dado do React Query: um objeto novo a cada render refaria o formulário sem parar.
const dados = vi.hoisted(() => ({
  config: { enabled: true, every_messages: 5, min_confidence: 70 }, etapas: [] as unknown[], salvar: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useClientMemory", async (original) => ({
  ...(await original<typeof import("@/hooks/useClientMemory")>()),
  useAnalysisConfig: () => ({ data: dados.config, isLoading: false }),
  useSaveAnalysisConfig: () => ({ mutateAsync: dados.salvar, isPending: false }),
  useStageCriteria: () => ({ data: dados.etapas, isLoading: false }),
  useSaveStageCriteria: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { AnalysisSettingsPanel } from "./AnalysisSettingsPanel";

beforeEach(() => dados.salvar.mockReset().mockResolvedValue(undefined));

describe("os números da análise (CFG-19)", () => {
  const mensagens = () => screen.getByTestId("analysis-every");
  const confianca = () => screen.getByTestId("analysis-confidence");
  const escrever = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
  const salvar = () => act(async () => { fireEvent.click(screen.getByTestId("analysis-save")); });

  it("dá para apagar o número e escrever outro, e 0 de confiança vale 0", async () => {
    render(<AnalysisSettingsPanel />);
    escrever(mensagens(), "");
    expect(mensagens()).toHaveValue(null);
    escrever(mensagens(), "12");
    escrever(confianca(), "0");
    expect(confianca()).toHaveValue(0);
    await salvar();
    expect(dados.salvar).toHaveBeenCalledWith({ enabled: true, every_messages: 12, min_confidence: 0 });
  });

  it("campo vazio ao salvar fica com o que já valia; fora do limite vai para o limite; e o campo mostra o que ficou", async () => {
    render(<AnalysisSettingsPanel />);
    escrever(mensagens(), "");
    escrever(confianca(), "250");
    await salvar();
    expect(dados.salvar).toHaveBeenCalledWith({ enabled: true, every_messages: 5, min_confidence: 100 });
    expect(mensagens()).toHaveValue(5);
    expect(confianca()).toHaveValue(100);
    escrever(mensagens(), "0");
    await salvar();
    expect(dados.salvar).toHaveBeenLastCalledWith({ enabled: true, every_messages: 1, min_confidence: 100 });
  });
});

describe("AnalysisSettingsPanel", () => {
  it("o nome do interruptor é o texto ao lado dele, sem um aria-label diferente", () => {
    render(<AnalysisSettingsPanel />);
    const interruptor = screen.getByRole("switch", { name: "Analisar as conversas automaticamente" });
    expect(interruptor).toHaveAttribute("data-testid", "analysis-enabled");
    expect(interruptor).not.toHaveAttribute("aria-label");
  });

  it("chama o número da IA pelo nome da ficha: a qualificação da IA, de 0 a 100", () => {
    const { container } = render(<AnalysisSettingsPanel />);
    const texto = container.textContent ?? "";
    expect(texto).toContain("objeções e a qualificação da IA, de 0 a 100.");
    expect(texto).toContain("O contato ganha pontos na primeira vez que a qualificação da IA chega a 70.");
    expect(texto).not.toMatch(/\blead\b/);
    expect(texto).not.toMatch(/\bnota\b/);
  });
});
