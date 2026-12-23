// Onde a leitura de uma lista parou: a data e o id da última linha entregue. Contando quantas
// linhas pular, a que muda no meio da leitura vai para o fim, as outras andam uma posição e uma
// delas se perde.
export interface Cursor {
  quando: string;
  id: string;
}

const MARCO = /^(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))\|([\w-]{1,64})$/;

/** Uma palavra só, sem nada a escapar no endereço: quem lê devolve do jeito que veio. */
export const escreverCursor = (quando: unknown, id: unknown): string =>
  btoa(`${quando}|${id}`).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** null quando não saiu daqui. */
export function lerCursor(texto: string): Cursor | null {
  try {
    const [, quando, id] = MARCO.exec(atob(texto.replaceAll("-", "+").replaceAll("_", "/"))) ?? [];
    return id ? { quando, id } : null;
  } catch {
    return null;
  }
}

/** O filtro do que vem depois dele, na ordem da coluna e, no empate, do id. */
export function depoisDe(coluna: string, { quando, id }: Cursor, crescente: boolean): string {
  const depois = crescente ? "gt" : "lt";
  return `${coluna}.${depois}."${quando}",and(${coluna}.eq."${quando}",id.${depois}."${id}")`;
}
