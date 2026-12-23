// Trabalho em lote das functions agendadas (mensagens programadas, pesquisa,
// acompanhamento, campanha).
//
// Uma a uma, sem limite de tempo, um provedor fora do ar segurava a fila de todo
// mundo até a function ser interrompida no meio.

export interface Ritmo {
  /** Grupos ao mesmo tempo. */
  aoMesmoTempo?: number;
  /** Depois disso nenhum item novo começa. O tempo máximo de uma function é 150 s. */
  tempoMs?: number;
  agora?: () => number;
}

/**
 * Faz cada item, em ordem dentro do grupo e com vários grupos ao mesmo tempo. O grupo
 * é o que não pode ser atropelado (o número que envia) ou que trava junto (o servidor).
 * O erro de um item não impede os outros. Devolve quantos ficaram para a próxima vez.
 */
export async function porGrupo<T>(
  itens: T[], grupoDe: (item: T) => string, fazer: (item: T) => Promise<unknown>,
  { aoMesmoTempo = 8, tempoMs = 100_000, agora = Date.now }: Ritmo = {},
): Promise<{ feitos: number; sobraram: number }> {
  const fim = agora() + tempoMs;
  const grupos = new Map<string, T[]>();
  for (const item of itens) {
    const grupo = grupoDe(item);
    grupos.set(grupo, [...(grupos.get(grupo) ?? []), item]);
  }
  const fila = [...grupos.values()];
  let feitos = 0;
  const trabalhar = async () => {
    for (let grupo = fila.shift(); grupo; grupo = fila.shift()) {
      for (const item of grupo) {
        if (agora() >= fim) return;
        feitos++;
        try {
          await fazer(item);
        } catch (e) {
          console.error("[disparo] item não concluído:", e instanceof Error ? e.message : e);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(aoMesmoTempo, fila.length) }, trabalhar));
  return { feitos, sobraram: itens.length - feitos };
}
