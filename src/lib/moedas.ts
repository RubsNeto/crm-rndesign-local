import { formatCurrency } from "@/lib/format";
import { moedaDe, REAL } from "@/lib/valor";

/**
 * Totais de negócios em mais de uma moeda. Somar dólar com real dá um número que não existe:
 * cada moeda tem a própria soma, e a tela mostra as duas ("R$ 12.500,00 + US$ 300,00").
 */

export { moedaDe, REAL };

/** A soma de cada moeda que não é o real. Só existe quando há negócio em outra moeda. */
export type OutrasMoedas = Record<string, number>;

export type SomaPorMoeda = { total: number; outras?: OutrasMoedas };

/** Em centavos: somar e tirar reais com casas decimais deixa resto ("-R$ 0,00"). O `+ 0` tira o -0. */
const emCentavos = (valor: number) => Math.round(valor * 100) / 100 + 0;

/** Soma o valor (ou tira, se ele for negativo) na moeda dele, sem mexer na soma de antes. */
export function somarNaMoeda<T extends SomaPorMoeda>(soma: T, valor: number, moeda: string): T {
  if (moeda === REAL) return { ...soma, total: emCentavos(soma.total + valor) };
  return { ...soma, outras: { ...soma.outras, [moeda]: emCentavos((soma.outras?.[moeda] ?? 0) + valor) } };
}

/** O total na tela: o real primeiro e as outras moedas depois. Sem nada em real, só as outras. */
export function textoDosTotais({ total, outras }: SomaPorMoeda): string {
  const deFora = Object.keys(outras ?? {}).filter((m) => outras![m] !== 0).sort()
    .map((m) => formatCurrency(outras![m], m));
  if (deFora.length === 0) return formatCurrency(total);
  return [...(total !== 0 ? [formatCurrency(total)] : []), ...deFora].join(" + ");
}
