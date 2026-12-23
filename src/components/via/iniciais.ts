/** A primeira letra inteira: um emoji ou uma letra rara ocupa duas posições do texto. */
const primeiras = (palavra: string, quantas: number) => Array.from(palavra).slice(0, quantas).join("");

/**
 * Iniciais a partir do NOME: derivação, não invenção. "Ana Ribeiro" vira "AR", "Maria da Silva" vira
 * "MS" e uma palavra só vira as duas primeiras letras. O emoji do nome do WhatsApp não conta, e quem só
 * tem telefone fica com os dois últimos números, que é o que muda de um para o outro.
 */
export function iniciais(nome: string): string {
  const palavras = (nome ?? "").split(/[\s.-]+/).map((p) => p.replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean);
  const comLetra = palavras.filter((p) => /\p{L}/u.test(p));
  if (comLetra.length === 0) return palavras.join("").slice(-2) || "?";
  if (comLetra.length === 1) return primeiras(comLetra[0], 2).toUpperCase();
  return (primeiras(comLetra[0], 1) + primeiras(comLetra[comLetra.length - 1], 1)).toUpperCase();
}
