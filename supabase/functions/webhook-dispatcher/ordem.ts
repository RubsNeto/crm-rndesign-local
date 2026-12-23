// A ordem das entregas do mesmo negócio.
//
// Quem guarda só a última situação do negócio (o Gestor de Tráfego) ficaria com o valor antigo se a
// entrega que falhou voltasse depois da correção. A mais antiga vai sempre antes da mais nova, mesmo que
// ainda esperasse a próxima tentativa.

export interface NaFila {
  id: string;
  endpoint_id: string;
  created_at: string;
  /** O id do negócio, nos eventos de negócio. */
  negocio: string | null;
}

/** `daVez`: na ordem em que vencem. `esperando`: as que falharam e só venceriam depois. */
export function naOrdemDoNegocio(daVez: NaFila[], esperando: NaFila[]): NaFila[] {
  const doNegocio = new Map<string, NaFila[]>();
  const chave = (e: NaFila) => `${e.endpoint_id} ${e.negocio}`;
  for (const e of [...daVez, ...esperando].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))) {
    if (e.negocio) doNegocio.set(chave(e), [...(doNegocio.get(chave(e)) ?? []), e]);
  }
  const fila = new Map<string, NaFila>();
  for (const e of daVez) {
    for (const anterior of doNegocio.get(chave(e)) ?? []) {
      if (anterior.id === e.id) break;
      fila.set(anterior.id, anterior);
    }
    fila.set(e.id, e);
  }
  return [...fila.values()];
}
