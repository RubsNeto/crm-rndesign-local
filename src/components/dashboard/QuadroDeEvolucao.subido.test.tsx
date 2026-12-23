import { render, screen, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { montarPainel, type LinhasDoPainel } from "@/lib/painel";
import { QuadroDeEvolucao } from "./QuadroDeEvolucao";

// No Subido, o indicador em zero diz o que falta para o número aparecer. Conferido em qualquer edição.
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "subido" }));

const AGORA = new Date("2026-11-11T15:00:00Z");
const linhas = (ganhos: LinhasDoPainel["ganhos"]): LinhasDoPainel => ({
  contatos: [{ id: "c1", source: "site", created_at: "2026-11-10T15:00:00Z" }],
  negocios: [],
  ganhos,
  conversas: [],
});

// O jsdom não tem ResizeObserver, que o gráfico usa para medir a largura.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

describe("QuadroDeEvolucao no Subido", () => {
  it("no lugar do zero grande, o que falta; o zero fica só para o leitor de tela", () => {
    render(<QuadroDeEvolucao data={montarPainel(linhas([{ value: 1500, closed_at: "2026-11-09T15:00:00Z" }]), 7, AGORA)} />);
    const conversas = screen.getByTestId("indicador-conversas");
    expect(screen.getByTestId("indicador-conversas-sem-valor")).toHaveTextContent("Aparece quando chegar uma conversa.");
    expect(conversas.querySelector("span.sr-only")).toHaveTextContent("0.");
    expect(within(conversas).queryByText("0")).not.toBeInTheDocument();
    // Com número, o indicador é o de sempre.
    expect(screen.queryByTestId("indicador-receita-sem-valor")).not.toBeInTheDocument();
    expect(screen.getByTestId("indicador-receita")).toHaveTextContent(/R\$\s1\.500/);
    expect(screen.getByTestId("indicador-receita")).toHaveTextContent("1 negócio ganho");
  });

  it("sem nenhum ganho, a receita diz o que falta uma vez só, sem o \"Nenhum negócio ganho\"", () => {
    render(<QuadroDeEvolucao data={montarPainel(linhas([]), 7, AGORA)} />);
    expect(screen.getByTestId("indicador-receita-sem-valor")).toHaveTextContent("Aparece quando um negócio com valor for ganho.");
    expect(screen.getByTestId("indicador-receita")).not.toHaveTextContent("Nenhum negócio ganho");
  });
});
