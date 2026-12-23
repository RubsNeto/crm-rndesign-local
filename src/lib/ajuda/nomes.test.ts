// A ajuda chama cada coisa pelo nome que está na tela: a tela diz funil, e não pipeline (AOV-8).
import { expect, it } from "vitest";
import { FAQ_SECOES } from "./faq";
import { GUIAS } from "./guias";
import { PROBLEMAS } from "./problemas";

// As `palavras` ficam de fora: são só para a busca achar o guia pelo nome antigo.
const TEXTOS = [
  ...FAQ_SECOES.flatMap((s) => [s.title, ...s.faqs.flatMap((f) => [f.q, f.a])]),
  ...GUIAS.flatMap((g) => [g.titulo, g.resumo, g.paraQue, g.onde.rotulo, ...g.passos.flatMap((p) => [p.texto, p.link?.rotulo ?? ""]), ...(g.dicas ?? [])]),
  ...PROBLEMAS.flatMap((p) => [p.sintoma, ...p.causas, ...p.solucao, p.link.rotulo]),
];

it("a ajuda diz funil, e não pipeline", () => {
  expect(TEXTOS.length).toBeGreaterThan(200);
  expect(TEXTOS.filter((t) => /pipeline/i.test(t))).toEqual([]);
});
