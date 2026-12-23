/**
 * O desenho da marca no símbolo da assistente: é só isto que muda de uma marca para a outra. O que
 * o símbolo faz (os cinco estados, as trocas, o traço que escreve) fica em Simbolo.tsx.
 *
 * Aqui, o "Traço VIA": as letras do logo da Viver de IA.
 */

/**
 * As letras, cheias, sem traço, como no logo: os três caminhos do VIA do kit oficial
 * (public/brand/icon.svg, 107 x 57), sem mudar um número.
 */
export const LETRAS: readonly string[] = [
  "M38.0481 55.3379C40.3349 58.5668 45.4855 56.9708 45.4855 52.9847V0H39.7634V47.6923L7.26745 0H0L37.9946 55.2606L38.0481 55.3379Z",
  "M56.4495 0.0577621V57.006H50.633L50.633 0.0577624L56.4495 0.0577621Z",
  "M69.0345 1.72585C66.7476 -1.50304 61.597 0.0929339 61.597 4.07898V57.0637H67.3191V9.3714L99.8151 57.0637H107.083L69.0879 1.80309L69.0345 1.72585Z",
];

/** Onde as letras ficam no quadrado de 100: 68% da largura, no centro. */
export const LUGAR_DAS_LETRAS = "translate(16 32.4) scale(0.634)";

/**
 * O traço do carregando, nas medidas do logo: um caminho só, pelo meio das letras, na ordem
 * de escrever (V, I, A). As passagens de uma letra para a outra caem fora delas, e o recorte
 * as esconde. Com um caminho só, o tracejado anda igual em todo navegador.
 */
export const MEIO_DAS_LETRAS = "M3.6 0L42.6 53.6L42.6 0L53.5 0L53.5 57.1L64.5 57.1L64.5 3.5L103.5 57.1";

/**
 * A espessura desse traço, nas medidas do logo. O ponto do VIA mais longe do meio (a ponta de
 * baixo do V e o alto do A) fica a 4,71 dele: com 10 (raio 5), o traço cobre tudo, e o recorte
 * segura o que sobra.
 */
export const ESPESSURA_DO_MEIO = 10;

/**
 * Abaixo deste lado (px) o VIA não se lê, e o desenho é um traço só: o V, 1º do logo (viewBox
 * 0 0 100 100). Com null, as letras valem em todo tamanho.
 */
export const TRACO_PEQUENO: { abaixoDe: number; d: string } | null = { abaixoDe: 40, d: "M35 29L63 71L63 29" };
