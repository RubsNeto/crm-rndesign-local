// A tela só oferece variável que o envio sabe trocar: a que não existe chegaria em
// branco no cliente, sem aviso.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { preencher, VARIAVEIS_FOLLOWUP, VARIAVEIS_MENSAGEM, valoresDaPessoa } from "./messageVars";

const PESSOA = { first_name: "Guilherme", last_name: "Barboza", empresa: "Acme" };

describe("variáveis oferecidas nas telas", () => {
  it.each([
    ["mensagem agendada", VARIAVEIS_MENSAGEM, valoresDaPessoa(PESSOA)],
    // Quem assina muda por conversa: o follow-up-dispatcher acrescenta.
    ["follow-up", VARIAVEIS_FOLLOWUP, valoresDaPessoa(PESSOA, { agente: "Sabrina" })],
  ])("%s: todas têm valor no envio", (_tela, variaveis, valores) => {
    for (const { chave } of variaveis) expect(preencher(`{{${chave}}}`, valores), chave).not.toBe("");
  });

  it("o follow-up manda quem assina", () => {
    const fonte = readFileSync("supabase/functions/followup-dispatcher/index.ts", "utf8");
    expect(fonte).toContain("{ agente: await quemAssina(");
  });
});
