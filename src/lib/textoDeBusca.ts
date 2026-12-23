/** O texto como a busca das listas compara: sem acento e sem diferença de maiúscula. "joao" acha "João". */
export function textoDeBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
