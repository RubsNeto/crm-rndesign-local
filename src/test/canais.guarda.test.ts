import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { expect, it } from "vitest";

/**
 * Dois canais de tempo real com o mesmo nome são um canal só: a tela que fecha primeiro cala a
 * outra. Cada uso leva o seu `useId()` no fim do nome (`instanceId` ou `instancia`).
 */
const RAIZ = resolve(__dirname, "../..");
function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

it("todo canal de tempo real tem nome próprio (TRV-20)", () => {
  const canais = arquivos(resolve(RAIZ, "src")).flatMap((a) =>
    [...readFileSync(a, "utf8").matchAll(/\.channel\(\s*([^)]*)\)/g)].map((m) => ({ onde: relative(RAIZ, a), nome: m[1] })),
  );
  expect(canais.length).toBeGreaterThan(5);
  expect(canais.filter(({ nome }) => !/:\$\{instan(?:ceId|cia)\}`$/.test(nome))).toEqual([]);
});
