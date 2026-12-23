import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAUSA_DA_BUSCA_MS, useTextoComPausa } from "./useTextoComPausa";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useTextoComPausa", () => {
  it("só muda depois da pausa: digitar uma palavra faz uma busca, não uma por letra", () => {
    const { result, rerender } = renderHook(({ texto }) => useTextoComPausa(texto), { initialProps: { texto: "" } });
    for (const texto of ["a", "an", "ana"]) {
      rerender({ texto });
      act(() => vi.advanceTimersByTime(PAUSA_DA_BUSCA_MS - 1));
      expect(result.current).toBe("");
    }
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe("ana");
  });

  it("limpar vale na hora", () => {
    const { result, rerender } = renderHook(({ texto }) => useTextoComPausa(texto), { initialProps: { texto: "ana" } });
    expect(result.current).toBe("ana");
    rerender({ texto: "" });
    expect(result.current).toBe("");
  });
});
