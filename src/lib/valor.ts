// O valor em reais na tela: a mesma leitura das functions (supabase/functions/_shared/valor.ts)
// e o que só a tela precisa, o texto do campo e as frases de erro.
import { lerMoeda, lerValor, NAO_ENTENDI } from "../../supabase/functions/_shared/valor.ts";

export { lerValor, NAO_ENTENDI };

export const MSG_VALOR_NAO_ENTENDIDO = "Confira o número. Escreva como 1.500,50.";
export const MSG_VALOR_NEGATIVO = "O número não pode ser negativo.";

export const REAL = "BRL";

/** O código da moeda em três letras. Vazio, ou um texto que não é moeda, vale real, o padrão do banco. */
export function moedaDe(codigo: unknown): string {
  const lida = lerMoeda(codigo);
  return lida === null || lida === NAO_ENTENDI ? REAL : lida;
}

const COM_CENTAVOS = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 10 });
const SEM_CENTAVOS = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 10 });

/**
 * O número como se escreve no campo: 1500.5 vira "1.500,50" e, sem centavos (quantidade,
 * taxa), 1500 vira "1.500". Sem valor, vazio.
 */
export function valorNoCampo(valor: number | string | null | undefined, centavos = true): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return "";
  const texto = (centavos ? COM_CENTAVOS : SEM_CENTAVOS).format(numero);
  // "150,125" deixaria dúvida na volta (veja `lerValor`), e abrir e salvar mudaria o valor.
  return lerValor(texto) === NAO_ENTENDI ? `${texto}0` : texto;
}

export interface ValorConferido {
  /** O número digitado; `null` com o campo vazio ou com erro. */
  numero: number | null;
  /** O que impede salvar, ou `null`. Campo vazio não é erro: quem exige valor confere à parte. */
  erro: string | null;
}

/** Lê o que a pessoa digitou antes de salvar. */
export function conferirValor(texto: string): ValorConferido {
  const lido = lerValor(texto);
  if (lido === NAO_ENTENDI) return { numero: null, erro: MSG_VALOR_NAO_ENTENDIDO };
  if (lido !== null && lido < 0) return { numero: null, erro: MSG_VALOR_NEGATIVO };
  return { numero: lido, erro: null };
}
