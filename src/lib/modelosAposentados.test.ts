// A cópia do aluno fica para sempre com o nome de modelo que recebeu: um nome
// que o provedor já tirou do ar, ou tem data para tirar, não pode voltar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FORA_DE_LINHA = /\b(?:gemini-(?:1|2)\.\d[\w.-]*|gpt-(?:3\.5|4)[\w.-]*|gpt-5(?:-(?:mini|nano|pro))?(?![\w.-])|claude-(?:instant|2|3)[\w.-]*|claude-(?:opus|sonnet|haiku)-(?:3|4)[\w-]*)/g;

const arquivos = (pasta: string): string[] =>
  readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(pasta, e.name)) : /\.tsx?$/.test(e.name) && !e.name.startsWith("modelosAposentados") ? [join(pasta, e.name)] : []);

describe("modelos de IA fora de linha", () => {
  it("nenhuma function nem tela pede um deles", () => {
    const achados = ["src", "supabase/functions"].flatMap((p) => arquivos(join(process.cwd(), p))).flatMap((a) =>
      (readFileSync(a, "utf8").match(FORA_DE_LINHA) ?? []).map((nome) => `${a.replace(`${process.cwd()}/`, "")}: ${nome}`));
    expect(achados).toEqual([]);
  });

  it("reconhece os antigos e deixa passar os atuais", () => {
    const antigos = ["google/gemini-2.5-flash", "gemini-2.5-pro", "gpt-4.1-mini", "gpt-4o", "gpt-5", "gpt-5-nano", "claude-sonnet-4-5", "claude-3-5-haiku-20241022"];
    const atuais = ["google/gemini-3.8-flash", "gemini-3.5-flash", "gpt-6-luna", "gpt-6.1-terra", "gpt-5.6-sol", "claude-haiku-5-5", "claude-sonnet-5-6"];
    expect(antigos.filter((n) => !n.match(FORA_DE_LINHA))).toEqual([]);
    expect(atuais.filter((n) => n.match(FORA_DE_LINHA))).toEqual([]);
  });
});
