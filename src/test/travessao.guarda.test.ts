import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Texto que a pessoa lê não tem travessão: vira ponto, vírgula ou dois-pontos. Aqui entra o texto
 * entre aspas e o que está solto na tela; comentário e mensagem do console ficam de fora.
 */
const RAIZ = resolve(__dirname, "../..");
function arquivos(pasta: string): string[] {
  return readdirSync(resolve(RAIZ, pasta), { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/(?:\.test|_test)\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

/** Instruções que só a IA lê. */
const SO_A_IA_LE = [
  "supabase/functions/_shared/studio.ts",
  "supabase/functions/ai-reply/index.ts",
  "supabase/functions/diagnose-ai-error/index.ts",
  "supabase/functions/generate-system-prompt/",
  "supabase/functions/improve-text/index.ts",
];

const noConsole = (no: ts.Node): boolean =>
  !!no && (ts.isCallExpression(no) && no.expression.getText().startsWith("console.") || (!!no.parent && noConsole(no.parent)));

function textosComTravessao(caminho: string): string[] {
  const codigo = readFileSync(resolve(RAIZ, caminho), "utf8");
  if (!codigo.includes("—")) return [];
  const fonte = ts.createSourceFile(caminho, codigo, ts.ScriptTarget.Latest, true, caminho.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const achados: string[] = [];
  const visitar = (no: ts.Node) => {
    const texto = ts.isStringLiteralLike(no) || ts.isJsxText(no) || no.kind === ts.SyntaxKind.TemplateHead
      || no.kind === ts.SyntaxKind.TemplateMiddle || no.kind === ts.SyntaxKind.TemplateTail ? (no as ts.LiteralLikeNode).text : "";
    // Sozinho, é o marcador de lista ou o "sem valor" de uma coluna.
    if (texto.includes("—") && texto.trim() !== "—" && !noConsole(no)) achados.push(`${caminho}: ${texto.trim().slice(0, 120)}`);
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return achados;
}

describe("texto sem travessão", () => {
  it("nem na tela nem no que as functions escrevem", () => {
    const todos = [...arquivos("src"), ...arquivos("supabase/functions")].filter((a) => !SO_A_IA_LE.some((p) => a.startsWith(p)));
    expect(todos.length).toBeGreaterThan(500);
    expect(todos.flatMap(textosComTravessao)).toEqual([]);
  });
});
