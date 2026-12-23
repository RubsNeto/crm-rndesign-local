import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/* Toda function entra por `servir` (_shared/distribuicao.ts): é ele que impede o modelo do CRM de mandar
   mensagem, gravar ou cadastrar. Um `Deno.serve` direto abriria essa porta sem ninguém notar. */

const PASTA = resolve(__dirname, "../../supabase/functions");
const functions = readdirSync(PASTA).filter((n) => n !== "_shared" && statSync(resolve(PASTA, n)).isDirectory());
const entrada = (nome: string) => readFileSync(resolve(PASTA, nome, "index.ts"), "utf8");
/** O código sem os comentários de linha, que podem citar qualquer coisa. */
const semComentario = (texto: string) => texto.replace(/^\s*\/\/.*$/gm, "");

describe("a entrada das functions", () => {
  it("são todas as do projeto", () => {
    expect(functions.length).toBeGreaterThan(70);
  });

  it.each(functions)("%s entra por `servir`, uma vez, e nunca por Deno.serve", (nome) => {
    const codigo = semComentario(entrada(nome));
    expect(codigo).not.toContain("Deno.serve");
    expect(codigo.match(/^servir\(/gm)).toHaveLength(1);
    expect(codigo).toContain('import { servir } from "../_shared/distribuicao.ts";');
  });

  it("antes de a cópia ter dono, só a conferência do cadastro atende", () => {
    expect(functions.filter((nome) => entrada(nome).includes("antesDoDono: true"))).toEqual(["validate-signup"]);
  });
});
