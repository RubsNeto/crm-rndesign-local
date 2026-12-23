// Corta um texto sem partir um emoji ao meio. O banco recusa o pedido inteiro por causa da
// metade que sobra, e a mensagem do cliente se perdia: o provedor entregava de novo e dava
// o mesmo erro.

/** O texto sem o que o banco recusa: o caractere nulo e a metade de um emoji. */
export function textoValido(texto: string): string {
  // Com o `u`, o emoji inteiro conta como um caractere só, e a faixa só acha a metade solta.
  return texto.split("\0").join("").replace(/[\uD800-\uDFFF]/gu, "");
}

/** Os primeiros `max` caracteres. */
export function cortar(texto: string, max: number): string {
  return textoValido(texto.slice(0, max));
}
