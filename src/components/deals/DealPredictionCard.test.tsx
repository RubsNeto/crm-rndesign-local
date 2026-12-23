import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Deal } from "@/hooks/useDeals";
import { DealPredictionCard } from "./DealPredictionCard";

const { toast, calcular } = vi.hoisted(() => ({ toast: { error: vi.fn() }, calcular: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useDealPrediction", () => ({ usePredictDealClose: () => ({ mutate: calcular, isPending: false }) }));

const negocio = (extra: Partial<Deal> = {}) =>
  ({
    id: "d1", status: "open", ai_close_probability: 62, ai_close_factors: [{ factor: "12 dias no funil", impact: "positivo" }],
    ai_close_probability_updated_at: new Date().toISOString(), ...extra,
  }) as unknown as Deal;

beforeEach(() => {
  toast.error.mockReset();
  calcular.mockReset().mockImplementation((_pedido, opcoes?: { onError?: (e: unknown) => void }) => opcoes?.onError?.(new Error("permission denied for table deals")));
});

describe("DealPredictionCard", () => {
  it("Recalcular que falha avisa (TRV-9)", () => {
    render(<DealPredictionCard deal={negocio()} />);
    expect(calcular).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Recalcular a previsão" }));
    expect(calcular).toHaveBeenCalledWith({ dealId: "d1", force: true }, expect.anything());
    expect(toast.error).toHaveBeenCalledWith("Não foi possível recalcular a previsão. Tente de novo.");
  });

  it("o cálculo sozinho, ao abrir, falha calado: ninguém pediu", () => {
    render(<DealPredictionCard deal={negocio({ ai_close_probability: null, ai_close_probability_updated_at: null })} />);
    expect(calcular).toHaveBeenCalledWith({ dealId: "d1" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("diz de onde vem o número sem sigla nem inglês (AOV-8)", () => {
    render(<DealPredictionCard deal={negocio()} />);
    const texto = screen.getByTestId("deal-prediction").textContent ?? "";
    expect(texto).toContain("Baseado no tempo no funil, nas conversas, na qualificação do contato e em negócios parecidos.");
    expect(texto).not.toMatch(/BANT|pipeline|deals?\b/i);
  });
});
