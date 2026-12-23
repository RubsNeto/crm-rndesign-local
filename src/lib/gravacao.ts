/**
 * Confere o que voltou depois de mudar ou excluir. Sem linha, nada foi gravado: a pessoa perdeu o
 * cliente com a tela aberta, e o banco não chama isso de erro. A tela dizia "atualizado".
 */
export function exigirQueGravou(linhas: readonly unknown[] | null, oQue: string): void {
  if (!linhas?.length) throw new Error(`${oQue} não está mais com você. Recarregue a página.`);
}
