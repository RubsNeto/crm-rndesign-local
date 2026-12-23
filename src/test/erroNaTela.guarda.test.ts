import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Erro do banco ou da API é inglês e termo técnico: na tela vai a frase de `textoDoErro`
 * (src/lib/erroNaTela.ts). Estes padrões mostravam a mensagem crua para quem usa o CRM.
 */
const CRUS = [
  /instanceof Error(?: && [\w.!()]+)*\s*\?\s*\w+\.message/,
  /toast\.(?:error|warning)\(\s*\w+\.message/,
];
/** Quem guarda o texto cru para traduzir depois, ou para gravar no registro. */
const PODEM = new Set([
  "src/components/auth/LoginForm.tsx",
  "src/components/auth/SignupForm.tsx",
  "src/components/conexao/servicos.ts",
  "src/components/whatsapp/EvolutionSetup.tsx",
  "src/hooks/useConversationImport.ts",
  "src/hooks/useWhatsappTemplateDrafts.ts",
]);

const RAIZ = resolve(__dirname, "../..");
function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

describe("erro cru não vai para a tela", () => {
  it("telas e hooks usam textoDoErro", () => {
    const achados = ["src/components", "src/pages", "src/hooks"]
      .flatMap((p) => arquivos(resolve(RAIZ, p)))
      .map((a) => ({ nome: relative(RAIZ, a), texto: readFileSync(a, "utf8") }))
      .filter(({ nome, texto }) => !PODEM.has(nome) && CRUS.some((r) => r.test(texto)))
      .map(({ nome }) => nome);
    expect(achados).toEqual([]);
  });
});
