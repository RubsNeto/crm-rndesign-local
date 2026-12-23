import { describe, expect, it } from "vitest";

import * as validacao from "./validacao";
import {
  conferirSenha,
  ERRO_SENHA_NOVA,
  esquemaCriar,
  esquemaEntrar,
  primeiroProblema,
  SENHA_MINIMA,
  SENHA_NOVA_MINIMA,
  senhaLongaDemais,
} from "./validacao";

/** Os ids dos itens marcados, na ordem da tela. */
const marcados = (senha: string) =>
  conferirSenha(senha)
    .itens.filter((i) => i.ok)
    .map((i) => i.id);

describe("conferirSenha: a lista da senha nova", () => {
  it("vazia: somente o requisito de tamanho", () => {
    expect(conferirSenha("")).toEqual({
      itens: [{ id: "tamanho", texto: "6 caracteres ou mais", ok: false }],
      ok: false,
    });
  });

  it("aceita qualquer composição com pelo menos 6 caracteres", () => {
    for (const senha of ["abcdef", "123456", "!!!!!!", "SEGREDO", "Senha1!", "áéíóúç"]) {
      expect(conferirSenha(senha).ok).toBe(true);
    }
    expect(conferirSenha("curta").ok).toBe(false);
  });

  it("conta caracteres, inclusive emoji", () => {
    expect(marcados("abc😀😀")).toEqual([]);
    expect(marcados("abc😀😀😀")).toEqual(["tamanho"]);
    expect(SENHA_NOVA_MINIMA).toBe(6);
  });
});

describe("senhaLongaDemais: o limite de 72 do servidor é em bytes", () => {
  it("72 bytes passa, 73 não", () => {
    expect(senhaLongaDemais("a".repeat(72))).toBe(false);
    expect(senhaLongaDemais("a".repeat(73))).toBe(true);
  });

  it("letra com acento ocupa 2 bytes", () => {
    expect(senhaLongaDemais("é".repeat(36))).toBe(false);
    expect(senhaLongaDemais("é".repeat(37))).toBe(true);
  });
});

describe("esquemas", () => {
  const criar = (password: string, confirmPassword = password) =>
    esquemaCriar.safeParse({ fullName: "Ana Souza", email: "ana@empresa.com.br", password, confirmPassword });

  it("Criar conta recusa a senha fora da lista, no campo senha, com a regra inteira", () => {
    const r = criar("curta");
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(primeiroProblema(r.error)).toEqual({ campo: "senha", mensagem: ERRO_SENHA_NOVA });
    }
    expect(ERRO_SENHA_NOVA).toBe(
      "A senha precisa ter 6 caracteres ou mais.",
    );
  });

  it("Criar conta aceita a senha simples e recusa a que passa de 72 bytes", () => {
    expect(criar("123456").success).toBe(true);
    const r = criar(`Aa1!${"é".repeat(35)}`);
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(primeiroProblema(r.error)).toEqual({ campo: "senha", mensagem: "Use no máximo 72 caracteres na senha." });
    }
  });

  it("Entrar continua aceitando a senha antiga de 6 caracteres", () => {
    expect(SENHA_MINIMA).toBe(6);
    expect(esquemaEntrar.safeParse({ email: "ana@empresa.com.br", password: "abcdef" }).success).toBe(true);
    expect(esquemaEntrar.safeParse({ email: "ana@empresa.com.br", password: "segredo1" }).success).toBe(true);
    expect(esquemaEntrar.safeParse({ email: "ana@empresa.com.br", password: "abcde" }).success).toBe(false);
  });

  it("reconhece o usuário master no login", () => {
    expect(esquemaEntrar.parse({ email: " ADMIN ", password: "segredo1" }).email).toBe("admin@example.com");
    expect(esquemaEntrar.safeParse({ email: "outro", password: "segredo1" }).success).toBe(false);
  });

  it("a medida antiga e o mínimo provisório da redefinição saíram", () => {
    expect("medidaSenha" in validacao).toBe(false);
    expect("SENHA_MINIMA_REDEFINIR" in validacao).toBe(false);
  });
});
