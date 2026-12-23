// O nome para falar com a pessoa (_shared/nomeDaPessoa.ts).
import { describe, expect, it } from "vitest";
import { nomeDaPessoa } from "../../supabase/functions/_shared/nomeDaPessoa";

describe("nomeDaPessoa", () => {
  it("o primeiro nome e o nome inteiro, sem espaço sobrando", () => {
    expect(nomeDaPessoa({ first_name: " Ana Clara ", last_name: "Souza" })).toEqual({ primeiro: "Ana Clara", completo: "Ana Clara Souza" });
    expect(nomeDaPessoa({ first_name: "Ana", last_name: null })).toEqual({ primeiro: "Ana", completo: "Ana" });
    expect(nomeDaPessoa({ first_name: "山田" }).primeiro).toBe("山田");
  });

  // O que o CRM grava no lugar do nome de quem chegou sem ele.
  it.each(["5511987654321", "(11) 98765-4321", "+351 912 345 678", "ana@exemplo.com", "Sem nome", "Contato", "🔥", "  ", null])(
    "%j não é nome", (first_name) => {
      expect(nomeDaPessoa({ first_name, last_name: null })).toEqual({ primeiro: "", completo: "" });
    },
  );

  it("telefone no nome e sobrenome de verdade: só o sobrenome serve", () => {
    expect(nomeDaPessoa({ first_name: "11987654321", last_name: "Souza" })).toEqual({ primeiro: "", completo: "Souza" });
  });

  it("sem cadastro, vazio", () => {
    expect(nomeDaPessoa(null)).toEqual({ primeiro: "", completo: "" });
  });
});
