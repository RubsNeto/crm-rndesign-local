import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A gravação só termina com a tela já relida: o `onSuccess` devolve a promessa da releitura
 * (`return reler(...)`, em src/lib/releitura.ts). Sem devolver, o botão volta por um instante com
 * o dado antigo, e quem clica de novo grava em cima dele.
 */
const PODEM = new Set([
  // Mover no quadro já mostra o resultado antes de gravar: a fila não espera a releitura.
  "src/hooks/useDeals.ts",
  // Escrevem o resultado no cache e trocam de tela logo depois.
  "src/hooks/useModeloDoCRM.ts",
  "src/hooks/useSetup.ts",
]);

const RAIZ = resolve(__dirname, "../..");
function arquivos(pasta: string): string[] {
  return readdirSync(resolve(RAIZ, pasta), { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

/** O corpo entre chaves que começa em `inicio` (logo depois do `{`). */
function corpo(texto: string, inicio: number): string {
  let abertas = 1;
  let i = inicio;
  for (; abertas > 0 && i < texto.length; i++) {
    if (texto[i] === "{") abertas++;
    else if (texto[i] === "}") abertas--;
  }
  return texto.slice(inicio, i - 1);
}

const COMECO = /\bon(?:Success|Settled)\s*:\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>\s*\{/g;

/** Os `onSuccess` e `onSettled` com corpo que mandam reler e não esperam. */
export const naoEsperam = (texto: string) =>
  [...texto.matchAll(COMECO)]
    .map((m) => corpo(texto, m.index! + m[0].length))
    .filter((c) => /\b(?:invalidate\w*|reler|refetch\w*)\(/.test(c) && !/\b(?:return|await)\b/.test(c));

describe("a gravação espera a releitura", () => {
  it("todo onSuccess que manda reler devolve a promessa", () => {
    const achados = ["src/components", "src/pages", "src/hooks"].flatMap(arquivos)
      .map((a) => relative(RAIZ, resolve(RAIZ, a)))
      .filter((a) => !PODEM.has(a) && naoEsperam(readFileSync(resolve(RAIZ, a), "utf8")).length > 0);
    expect(achados).toEqual([]);
  });

  it("a guarda pega o que não espera, e deixa passar o que devolve", () => {
    expect(naoEsperam(`onSuccess: () => { qc.invalidateQueries({ queryKey: ["a"] }); },`)).toHaveLength(1);
    expect(naoEsperam(`onSettled: (_d, _e, { id }) => { void reler(qc, [["a", id]]); },`)).toHaveLength(1);
    expect(naoEsperam(`onSuccess: () => { limpar(); return reler(qc, [["a"]]); },`)).toHaveLength(0);
    expect(naoEsperam(`onSuccess: () => { toast.success("Feito"); },`)).toHaveLength(0);
  });
});
