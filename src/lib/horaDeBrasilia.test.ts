import { describe, expect, it, vi } from "vitest";
import { deInputLocal, limitesDoCampo, paraInputLocal } from "./horaDeBrasilia";

const AGORA = new Date("2026-11-19T13:00:00Z");

/** Roda como se o computador estivesse em outro fuso. */
function noFuso<T>(fuso: string, fazer: () => T): T {
  const antes = process.env.TZ;
  process.env.TZ = fuso;
  try {
    return fazer();
  } finally {
    process.env.TZ = antes;
  }
}

describe("o campo de data e hora, no relógio de Brasília", () => {
  it("mostra e lê a mesma hora em qualquer fuso", () => {
    for (const fuso of ["America/Sao_Paulo", "America/Manaus", "Europe/Lisbon"]) {
      noFuso(fuso, () => {
        expect(paraInputLocal(new Date("2026-11-20T02:30:00Z"))).toBe("2026-11-19T23:30");
        expect(deInputLocal("2026-11-20T10:00", AGORA)?.toISOString()).toBe("2026-11-20T13:00:00.000Z");
      });
    }
  });

  it("quem abre a tela em outro fuso também vê a hora de Brasília", async () => {
    const antes = process.env.TZ;
    process.env.TZ = "Europe/Lisbon";
    // O formato nasce com o arquivo: lido de novo, ele pegaria o fuso do aparelho.
    vi.resetModules();
    try {
      const doAparelho = await import("./horaDeBrasilia");
      expect(doAparelho.paraInputLocal(new Date("2026-11-20T02:30:00Z"))).toBe("2026-11-19T23:30");
    } finally {
      process.env.TZ = antes;
    }
  });

  it("vai do ano 2000 ao fim do quinto ano à frente, contado em Brasília", () => {
    expect(limitesDoCampo(AGORA)).toEqual({ min: "2000-01-01T00:00", max: "2031-12-31T23:59" });
    // Ainda é 31/12/2026 em Brasília.
    expect(limitesDoCampo(new Date("2027-01-01T02:00:00Z")).max).toBe("2031-12-31T23:59");
    expect(deInputLocal("2031-12-31T23:59", AGORA)).not.toBeNull();
  });

  it("vazio, pela metade, com o ano errado ou longe demais: nada", () => {
    for (const valor of ["", "2026-11-20", "20266-11-20T10:00", "0202-11-20T10:00", "2062-11-20T10:00", "2026-13-45T10:00"]) {
      expect(deInputLocal(valor, AGORA)).toBeNull();
    }
  });
});
