import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * O valor em reais tem uma leitura só (supabase/functions/_shared/valor.ts). Quando cada
 * lugar lia do seu jeito, "1.500" virava R$ 1,50 num e "1500.50" virava R$ 150.050,00 noutro.
 */
const RAIZ = resolve(__dirname, "../..");
const ler = (caminho: string) => readFileSync(resolve(RAIZ, caminho), "utf8");
function arquivos(pasta: string): string[] {
  return readdirSync(resolve(RAIZ, pasta), { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(e.name) && !/(?:\.test|_test)\.tsx?$/.test(e.name) ? [caminho] : [];
  });
}

/** Trocar a vírgula pelo ponto é como toda leitura caseira de número começa. */
const LEITURA_CASEIRA = /\.replace\(\s*(?:","|',')\s*,\s*(?:"\."|'\.')\s*\)/;
/** O que não é dinheiro digitado por alguém. */
const PODEM = new Set([
  "supabase/functions/_shared/valor.ts",
  // Resposta de sistema de fora, com regra própria (achado D-5).
  "supabase/functions/_shared/receita.ts",
  // Dados fictícios da vitrine, porcentagem da etapa e segundos de espera da IA.
  "src/components/modelo/miniaturas/tipos.ts",
  "src/lib/etapasFunil.ts",
  "src/components/settings/AISettings.tsx",
]);

/** Por onde entra valor em reais que não veio da tela. */
const ENTRADAS = [
  "supabase/functions/_shared/importar.ts",
  "supabase/functions/_shared/formRules.ts",
  "supabase/functions/api/rotas.ts",
  "supabase/functions/erp-webhook/index.ts",
  "supabase/functions/submit-capture-form/index.ts",
  "supabase/functions/webhook-inbound/index.ts",
];

describe("valor em reais: uma leitura só", () => {
  it("ninguém lê número do seu jeito", () => {
    const achados = [...arquivos("src"), ...arquivos("supabase/functions")]
      .map((a) => relative(RAIZ, resolve(RAIZ, a)))
      .filter((a) => !PODEM.has(a) && LEITURA_CASEIRA.test(ler(a)));
    expect(achados).toEqual([]);
  });

  it.each(ENTRADAS)("%s usa a leitura única", (caminho) => {
    const texto = ler(caminho);
    expect(texto).toMatch(/from "\.{1,2}\/(?:_shared\/)?valor\.ts"/);
    // `Number(payload.valor)` transformava "1.500,50" em NaN, e o NaN em erro do banco.
    expect(texto).not.toMatch(/Number\((?:payload|body|dados|d|n|p)\.(?:valor|value|amount|price|preco|quantidade|quantity)\b/);
  });

  it("nenhum campo com R$ no rótulo é type=\"number\"", () => {
    // Do rótulo com R$ até o fim do campo que vem logo depois dele.
    const comNumero = arquivos("src").filter((a) =>
      ler(a).split(/(?=<Label\b|rotulo=)/).some((trecho) => {
        const [rotulo, resto] = [trecho.slice(0, 160), trecho.slice(0, 700)];
        return rotulo.includes("(R$)") && /type="number"/.test(resto.split("/>")[0]);
      }));
    expect(comNumero).toEqual([]);
  });
});
