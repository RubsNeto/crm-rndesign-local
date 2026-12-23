/**
 * Marca ou desmarca um contato da lista. Com o Shift, vão junto todos os que estão entre ele e o último
 * clicado, na ordem da tela, como numa planilha.
 */
export function marcarNaLista(
  marcados: ReadonlySet<string>,
  daTela: readonly string[],
  id: string,
  desde: string | null = null,
): Set<string> {
  const de = desde === null ? -1 : daTela.indexOf(desde);
  const ate = daTela.indexOf(id);
  const mudam = de < 0 || ate < 0 ? [id] : daTela.slice(Math.min(de, ate), Math.max(de, ate) + 1);
  const novos = new Set(marcados);
  const marcar = !marcados.has(id);
  for (const um of mudam) {
    if (marcar) novos.add(um);
    else novos.delete(um);
  }
  return novos;
}
