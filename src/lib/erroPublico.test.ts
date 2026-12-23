import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { erroPublico } from "../../supabase/functions/_shared/erroPublico.ts";

describe("o erro que sai para quem chamou (SEG-12, INT-22)", () => {
  const log = vi.spyOn(console, "error");
  beforeEach(() => void log.mockReset().mockImplementation(() => undefined));
  afterEach(() => void log.mockReset());

  it.each([
    ["22P02", 422, "Um dos campos veio com um valor que o CRM não aceita."],
    ["23514", 422, "Um dos campos veio com um valor que o CRM não aceita."],
    ["23505", 409, "Já existe um registro igual a este."],
    ["57014", 500, "Não deu para concluir agora. Tente de novo em instantes."],
  ])("o código %s do banco vira %i, sem a mensagem crua nem no log", (code, status, frase) => {
    expect(erroPublico("api", { code, message: 'duplicate key: (email)=(ana@cliente.com)' })).toEqual({ status, frase });
    expect(JSON.stringify(log.mock.calls)).toContain(code);
    expect(JSON.stringify(log.mock.calls)).not.toContain("ana@cliente.com");
  });

  it("o erro do código aparece no log e não na resposta", () => {
    expect(erroPublico("api", new TypeError("x is undefined"))).toEqual({ status: 500, frase: "Não deu para concluir agora. Tente de novo em instantes." });
    expect(JSON.stringify(log.mock.calls)).toContain("x is undefined");
  });

  // O erro que ninguém previu não dá para provocar por fora: a guarda é no texto da function.
  it.each(["api", "webhook-inbound", "erp-webhook", "store-api-key"])("%s: o último catch responde por aqui", (nome) => {
    const fonte = readFileSync(`supabase/functions/${nome}/index.ts`, "utf8");
    const ultimoCatch = fonte.slice(fonte.lastIndexOf("} catch (e"));
    expect(ultimoCatch).toMatch(new RegExp(`erroPublico\\("${nome}", e(rr)?\\)`));
  });
});
