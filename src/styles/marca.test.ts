import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CANAL } from "@/lib/marca";

/**
 * A folha da marca (src/styles/marca.css) só troca valores: quem usa cada um são as outras
 * folhas e as telas. Um token que ninguém lê é uma troca que não aparece.
 */
const src = resolve(__dirname, "..");
const semComentario = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const marca = semComentario(readFileSync(resolve(__dirname, "marca.css"), "utf8"));

const declarados = [...new Set([...marca.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]))];

describe("a folha da marca", () => {
  it("entra depois das folhas gerais: o valor dela vence", () => {
    const entrada = readFileSync(resolve(src, "main.tsx"), "utf8");
    const ordem = ["./index.css", "./styles/jornada.css", "./styles/marca.css"].map((f) => entrada.indexOf(`import "${f}"`));
    expect(ordem.every((i) => i >= 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });

  it("todo token que ela declara é lido por alguém", () => {
    const lidos = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.(css|tsx?)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => readFileSync(resolve(src, f), "utf8"))
      .concat(readFileSync(resolve(src, "../tailwind.config.ts"), "utf8"))
      .join("\n");
    expect(declarados.filter((t) => !new RegExp(`var\\(${t}\\s*[,)]`).test(lidos))).toEqual([]);
  });

  it.runIf(CANAL === "subido")("o Subido não tem ciano: os quatro tons viram os dele", () => {
    for (const tom of ["", "-forte", "-claro", "-nevoa"]) {
      const valor = marca.match(new RegExp(`--via-ciano${tom}:\\s*([^;]+);`))?.[1];
      expect(valor, `--via-ciano${tom}`).toMatch(/^var\(--(via-navy|subido-blue)/);
    }
  });
});
