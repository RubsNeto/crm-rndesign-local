import { describe, expect, it } from "vitest";
import { numeroDoCampo } from "./numeroDoCampo";

const LIMITES = { min: 15, max: 240 };

describe("numeroDoCampo", () => {
  it("o que foi escrito, inteiro e dentro dos limites", () => {
    expect(numeroDoCampo("45", LIMITES, 30)).toBe(45);
    expect(numeroDoCampo("44.6", LIMITES, 30)).toBe(45);
    expect(numeroDoCampo("1", LIMITES, 30)).toBe(15);
    expect(numeroDoCampo("999", LIMITES, 30)).toBe(240);
  });

  it("vazio ou sem número: fica o que já valia", () => {
    for (const texto of ["", "  ", "abc"]) expect(numeroDoCampo(texto, LIMITES, 30)).toBe(30);
  });
});
