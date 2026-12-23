// De onde sai o valor de cada {{1}}, {{2}} de um modelo aprovado, na campanha, no follow-up
// e na abordagem ativa. Fica gravado na ordem das variáveis: o primeiro item é o {{1}}.
import type { Valores } from "./textoComVariaveis.ts";
import { cortar } from "./cortar.ts";

export const FONTES_DA_VARIAVEL = [
  { valor: "nome", rotulo: "Nome" },
  { valor: "sobrenome", rotulo: "Sobrenome" },
  { valor: "nome_completo", rotulo: "Nome completo" },
  { valor: "empresa", rotulo: "Empresa" },
  { valor: "email", rotulo: "E-mail" },
  { valor: "telefone", rotulo: "Telefone" },
  { valor: "agente", rotulo: "Atendente" },
  { valor: "fixo", rotulo: "Texto fixo" },
] as const;
export type FonteDaVariavel = (typeof FONTES_DA_VARIAVEL)[number]["valor"];
export const rotuloDaFonte = (fonte: FonteDaVariavel): string => FONTES_DA_VARIAVEL.find((f) => f.valor === fonte)!.rotulo;

/** `valor` é o texto fixo ou, nas outras fontes, o que vai no lugar quando falta o dado. */
export interface VariavelDoModelo {
  fonte: FonteDaVariavel;
  valor: string;
}

/** Limites da Meta para o corpo de um modelo. */
const MAX_VARIAVEIS = 20;
const MAX_TEXTO = 1024;

/**
 * O que está gravado. Um item estranho invalida a lista inteira (null): pular uma
 * posição mandaria o dado errado para o cliente.
 */
export function lerVariaveis(bruto: unknown): VariavelDoModelo[] | null {
  if (bruto === null || bruto === undefined) return [];
  if (!Array.isArray(bruto) || bruto.length > MAX_VARIAVEIS) return null;
  const lidas: VariavelDoModelo[] = [];
  for (const item of bruto as ({ fonte?: unknown; valor?: unknown } | null)[]) {
    const fonte = FONTES_DA_VARIAVEL.find((f) => f.valor === item?.fonte)?.valor;
    if (!fonte) return null;
    lidas.push({ fonte, valor: typeof item?.valor === "string" ? item.valor : "" });
  }
  return lidas;
}

/** O que vai no lugar do nome e da empresa que faltam, na abordagem gravada do jeito antigo. */
const NO_LUGAR = { nome: "cliente", empresa: "sua empresa" } as const;

/**
 * As variáveis da abordagem ativa. Antes ela guardava só "nome" e "empresa" (`template_params`),
 * na ordem em que a pessoa marcou.
 */
export function variaveisDaAbordagem(gravado: { template_variables?: unknown; template_params?: unknown }): VariavelDoModelo[] | null {
  if (gravado.template_variables !== undefined) return lerVariaveis(gravado.template_variables);
  const antigas = Array.isArray(gravado.template_params) ? gravado.template_params : [];
  return antigas.map((p) => (p === "empresa" ? { fonte: "empresa", valor: NO_LUGAR.empresa } : { fonte: "nome", valor: NO_LUGAR.nome }));
}

/** A Meta recusa variável com quebra de linha, espaço repetido ou longa demais. */
const emUmaLinha = (texto: string | null | undefined): string => cortar((texto ?? "").replace(/\s+/g, " ").trim(), MAX_TEXTO);

/** Os valores para uma pessoa, na ordem do modelo. `falta`: o dado que ela não tem e que não tem reserva. */
export function valoresDasVariaveis(variaveis: readonly VariavelDoModelo[], daPessoa: Valores): { valores: string[]; falta: string | null } {
  const valores = variaveis.map((v) => emUmaLinha(v.fonte === "fixo" ? v.valor : daPessoa[v.fonte]) || emUmaLinha(v.valor));
  const vazia = valores.indexOf("");
  return { valores, falta: vazia < 0 ? null : rotuloDaFonte(variaveis[vazia].fonte).toLowerCase() };
}

/**
 * Campanha criada antes de cada variável ter a sua fonte: os valores saem das variáveis
 * escritas no texto dela ({{nome}}, {{empresa}}), na ordem em que aparecem.
 */
export const variaveisDoTexto = (texto: string): VariavelDoModelo[] =>
  [...texto.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)]
    .map((m) => ({ fonte: FONTES_DA_VARIAVEL.find((f) => f.valor === m[1])?.valor ?? "fixo", valor: "" }));
