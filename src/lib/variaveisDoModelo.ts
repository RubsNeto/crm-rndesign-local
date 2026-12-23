// As variáveis de um modelo aprovado nas telas de campanha, de follow-up e da abordagem ativa.
// O que se escolhe aqui é o que o envio lê (supabase/functions/_shared/variaveisDoModelo.ts).
import { rotuloDaFonte, type VariavelDoModelo } from "../../supabase/functions/_shared/variaveisDoModelo.ts";
import { renderTemplate, sugerirParametros, variaveisDoTemplate } from "@/lib/templateWhatsapp";

export {
  FONTES_DA_VARIAVEL, lerVariaveis, variaveisDaAbordagem, type FonteDaVariavel, type VariavelDoModelo,
} from "../../supabase/functions/_shared/variaveisDoModelo.ts";

/** Só serve para descobrir qual variável vem depois de um cumprimento. */
const E_NOME = "\u0000nome";

/**
 * Uma por {{n}} do texto. A que vem depois de um cumprimento ("Olá {{1}}") já nasce como
 * Nome; adivinhar as outras mandaria o dado errado sem ninguém perceber.
 */
export const variaveisIniciais = (corpo: string): VariavelDoModelo[] =>
  sugerirParametros(corpo, E_NOME).map((sugestao) => ({ fonte: sugestao === E_NOME ? "nome" : "fixo", valor: "" }));

/** As gravadas, ajustadas ao texto de hoje: o modelo pode ter ganhado ou perdido uma variável. */
export const variaveisPara = (corpo: string, gravadas: readonly VariavelDoModelo[]): VariavelDoModelo[] =>
  variaveisIniciais(corpo).map((inicial, i) => gravadas[i] ?? inicial);

/** Como a mensagem vai sair: o dado de cada contato entre colchetes, o texto fixo como foi escrito. */
export function previaDoModelo(corpo: string, variaveis: readonly VariavelDoModelo[]): string {
  return renderTemplate(corpo, variaveisDoTemplate(corpo).map((numero, i) => {
    const variavel = variaveis[i];
    if (variavel && variavel.fonte !== "fixo") return `[${rotuloDaFonte(variavel.fonte)}]`;
    return variavel?.valor.trim() || `{{${numero}}}`;
  }));
}

/** O que falta para as variáveis poderem ser gravadas; null quando não falta nada. */
export function motivoDasVariaveis(variaveis: readonly VariavelDoModelo[]): string | null {
  const vazia = variaveis.findIndex((v) => v.fonte === "fixo" && !v.valor.trim());
  return vazia < 0 ? null : `Escreva o texto da variável {{${vazia + 1}}}.`;
}
