import { describe, expect, it } from "vitest";
import { iniciais } from "./iniciais";

describe("iniciais", () => {
  it("o primeiro e o último nome", () => {
    expect(iniciais("Ana Ribeiro")).toBe("AR");
    expect(iniciais("Maria da Silva")).toBe("MS");
    expect(iniciais("ana-lúcia prado")).toBe("AP");
  });

  it("uma palavra só: as duas primeiras letras; sem nome, a interrogação", () => {
    expect(iniciais("Tereza")).toBe("TE");
    expect(iniciais("")).toBe("?");
    expect(iniciais(" · ")).toBe("?");
  });

  it("quem só tem telefone: os dois últimos números, e não um parêntese", () => {
    expect(iniciais("(11) 4999-1092")).toBe("92");
    expect(iniciais("+1 415 555-0134")).toBe("34");
  });

  it("o emoji do nome do WhatsApp não vira meio caractere", () => {
    expect(iniciais("🌸 Maria Souza 🌸")).toBe("MS");
    expect(iniciais("🔥Rafa")).toBe("RA");
    expect(iniciais("🔥")).toBe("?");
  });
});
