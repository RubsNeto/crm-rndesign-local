// O ritmo de uma rodada de campanha, sem banco e sem provedor (testado em
// src/lib/rodadaDaCampanha.test.ts).
//
// O provedor pode pedir calma, o acesso pode vencer no meio e alguém pode pausar. Em
// nenhum desses casos o resto da lista é gasto à toa: volta para a fila.

export interface Resultado {
  ok: boolean;
  motivo?: string;
  /** Pode ter chegado: não volta para a fila, para ninguém receber em dobro. */
  incerto?: boolean;
  /** O provedor pediu para esperar o próximo minuto. */
  espere?: boolean;
  /** Não diz nada sobre os outros: o número não existe, a pessoa pediu para não receber. */
  daPessoa?: boolean;
}

export interface Portas<D> {
  /** Os próximos da fila, já reservados. Vazio: acabou. */
  reservar(): Promise<D[]>;
  /** Manda e grava o que aconteceu. */
  enviar(destinatario: D): Promise<Resultado>;
  devolver(destinatarios: D[]): Promise<void>;
  /** Depois de cada lote, com o total desta rodada. Falso: alguém pausou ou cancelou. */
  continua(enviados: D[], enviadas: number): Promise<boolean>;
}

export interface FimDaRodada {
  enviadas: number;
  falharam: number;
  /** O provedor pediu calma: o resto sai na próxima rodada. */
  esperar: boolean;
  /** Por que a campanha não pode continuar sozinha, ou null. */
  pausa: string | null;
}

/** Tantas falhas seguidas pelo mesmo motivo, sem ser das pessoas: o problema é do número. */
const SEGUIDAS = 5;

export async function rodar<D>(
  portas: Portas<D>, { tempoMs, aoMesmoTempo = 4, agora = Date.now }: { tempoMs: number; aoMesmoTempo?: number; agora?: () => number },
): Promise<FimDaRodada> {
  const limite = agora() + tempoMs;
  const fim: FimDaRodada = { enviadas: 0, falharam: 0, esperar: false, pausa: null };
  // As últimas falhas pelo mesmo motivo. Com a pausa decidida, só recebe as que ainda
  // estavam a caminho.
  let seguidas: { motivo: string; quantas: number; voltam: D[] } = { motivo: "", quantas: 0, voltam: [] };
  const parar = () => fim.esperar || fim.pausa !== null || agora() >= limite;

  while (!parar()) {
    const fila = await portas.reservar();
    if (fila.length === 0) {
      // A lista acabou sem nenhuma sair: é o número que não está enviando, não as pessoas.
      if (seguidas.quantas > 0 && fim.enviadas === 0) fim.pausa = seguidas.motivo;
      break;
    }
    const enviados: D[] = [];
    const voltam: D[] = [];
    const trabalhar = async () => {
      while (fila.length > 0 && !parar()) {
        const destinatario = fila.shift()!;
        const r = await portas.enviar(destinatario);
        if (r.espere) fim.esperar = true;
        if (r.ok) {
          fim.enviadas++;
          enviados.push(destinatario);
          if (!fim.pausa) seguidas = { motivo: "", quantas: 0, voltam: [] };
        } else if (r.espere) {
          voltam.push(destinatario);
        } else {
          fim.falharam++;
          if (r.daPessoa) continue;
          const motivo = r.motivo ?? "O canal não aceitou o envio.";
          if (motivo !== seguidas.motivo) {
            if (fim.pausa) continue;
            seguidas = { motivo, quantas: 0, voltam: [] };
          }
          seguidas.quantas++;
          if (!r.incerto) seguidas.voltam.push(destinatario);
          if (seguidas.quantas >= SEGUIDAS) fim.pausa = motivo;
        }
      }
    };
    await Promise.all(Array.from({ length: aoMesmoTempo }, trabalhar));
    await portas.devolver([...fila, ...voltam]);
    if (!(await portas.continua(enviados, fim.enviadas))) break;
  }

  if (fim.pausa) {
    fim.falharam -= seguidas.voltam.length;
    await portas.devolver(seguidas.voltam);
  }
  return fim;
}
