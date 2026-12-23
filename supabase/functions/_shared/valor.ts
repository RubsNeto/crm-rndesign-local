// A leitura do valor em reais, uma só para o app inteiro: o campo da tela, a planilha,
// o webhook, a API e o formulário público passam por aqui.
//
// Antes cada um lia do seu jeito: "1.500" digitado virava R$ 1,50 e "1500.50" da planilha
// virava R$ 150.050,00 (AOV-1, VEN-1, VEN-2, VEN-21). Aqui o ponto com três dígitos depois
// é milhar e a vírgula é decimal. O que deixa dúvida não vira número: quem chama mostra o erro.

import { cortar } from "./cortar.ts";

/** O texto não é um valor. É texto, e não `null`, para ninguém confundir com campo vazio. */
export const NAO_ENTENDI = "nao_entendi" as const;

/** O número lido, `null` quando não há valor, ou `NAO_ENTENDI`. */
export type ValorLido = number | null | typeof NAO_ENTENDI;

/** Nenhum valor passa disto: texto comprido é outra coisa, e nem chega às expressões abaixo. */
const TAMANHO_MAXIMO = 60;
const SINAL = "[-\u2212]";
const MOEDA_ANTES = "(?:r\\$|us\\$|\\$|€|brl|usd|eur)";
const MOEDA_DEPOIS = "(?:r\\$|us\\$|\\$|€|brl|usd|eur|reais|real)";
const COM_MOEDA = new RegExp(`^(${SINAL})?\\s*${MOEDA_ANTES}?\\s*(${SINAL})?\\s*([\\d.,\\s]*\\d[.,]?)\\s*${MOEDA_DEPOIS}?$`);
/** O Excel escreve o zero da contabilidade como "R$ -", e muita planilha usa "-" no lugar do vazio. */
const SO_O_TRACO = new RegExp(`^${MOEDA_ANTES}?\\s*[-\u2212\u2013\u2014]$`);

/** O número escrito com ponto, vírgula ou espaço, ou `null` quando deixa dúvida. */
function semMoeda(texto: string): number | null {
  let t = texto;
  // Espaço só separa milhar: "1 500,50". Fora de grupos de três, é outra coisa.
  if (/\s/.test(t)) {
    if (!/^\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(t)) return null;
    t = t.replace(/\s/g, "");
  }
  // "1.500", "1.500.000" e "1.500,50".
  if (/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d*)?$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."));
  // "1,500.50" e "1,500,000", de sistema em inglês.
  if (/^[1-9]\d{0,2}(?:,\d{3})+\.\d*$/.test(t) || /^[1-9]\d{0,2}(?:,\d{3}){2,}$/.test(t)) return Number(t.replace(/,/g, ""));
  // "1,500" é mil e quinhentos em inglês e um e meio em português: errar aqui é errar por mil.
  // "01.500" também não se sabe o que é.
  if (/^[1-9]\d{0,2},\d{3}$/.test(t) || /^0\d+[.,]\d{3}$/.test(t)) return null;
  // "1500", "1500,5", "1500.50" e ",50".
  if (/^(?:\d+[.,]?\d*|[.,]\d+)$/.test(t)) return Number(t.replace(",", "."));
  return null;
}

export function lerValor(bruto: unknown): ValorLido {
  if (bruto === null || bruto === undefined) return null;
  // Número de JSON passa como está.
  if (typeof bruto === "number") return Number.isFinite(bruto) ? bruto : NAO_ENTENDI;
  if (typeof bruto !== "string") return NAO_ENTENDI;

  const texto = bruto.trim().toLowerCase();
  if (texto === "") return null;
  if (texto.length > TAMANHO_MAXIMO) return NAO_ENTENDI;
  if (SO_O_TRACO.test(texto)) return null;
  const partes = COM_MOEDA.exec(texto);
  if (!partes || (partes[1] && partes[2])) return NAO_ENTENDI;
  const numero = semMoeda(partes[3].trim());
  if (numero === null) return NAO_ENTENDI;
  return (partes[1] || partes[2]) && numero !== 0 ? -numero : numero;
}

/** A frase de quem recebe o valor de fora da tela (planilha, webhook e API). */
export function fraseNaoEntendi(bruto: unknown): string {
  const texto = typeof bruto === "string" ? bruto.trim() : JSON.stringify(bruto) ?? String(bruto);
  const curto = texto.length > 40 ? `${cortar(texto, 40)}…` : texto;
  return `Não entendi o valor "${curto}". Escreva só o número, como 1.500,50.`;
}

/** O número que veio de fora, ou o erro de quem chama. O que não dá para entender nunca vira zero. */
export function valorOuErro(bruto: unknown, recusar: (frase: string) => Error): number | null {
  const lido = lerValor(bruto);
  if (lido === NAO_ENTENDI) throw recusar(fraseNaoEntendi(bruto));
  return lido;
}

/** Como a moeda costuma vir escrita. O código de três letras não precisa estar aqui. */
const NOMES_DA_MOEDA = new Map([
  ["r$", "BRL"], ["real", "BRL"], ["reais", "BRL"],
  ["us$", "USD"], ["u$", "USD"], ["dolar", "USD"], ["dolares", "USD"],
  ["€", "EUR"], ["euro", "EUR"], ["euros", "EUR"],
  ["£", "GBP"], ["libra", "GBP"], ["libras", "GBP"],
]);

/**
 * O código da moeda ("BRL"), `null` quando não há moeda, ou `NAO_ENTENDI`. O texto gravado como
 * veio ("R$") derrubava a tela do negócio: o formatador só aceita o código.
 */
export function lerMoeda(bruto: unknown): string | null | typeof NAO_ENTENDI {
  if (bruto === null || bruto === undefined) return null;
  const texto = String(bruto).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!/[a-z$€£]/.test(texto)) return null;
  return NOMES_DA_MOEDA.get(texto) ?? (/^[a-z]{3}$/.test(texto) ? texto.toUpperCase() : NAO_ENTENDI);
}

/** A moeda que veio de fora da tela, ou o erro de quem chama: 300 dólares nunca viram 300 reais. */
export function moedaOuErro(bruto: unknown, recusar: (frase: string) => Error): string | null {
  const lida = lerMoeda(bruto);
  if (lida === NAO_ENTENDI) throw recusar(`Não entendi a moeda "${cortar(String(bruto).trim(), 40)}". Escreva o código, como BRL ou USD.`);
  return lida;
}
