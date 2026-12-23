// A fila de envio ao ERP (INT-5), com a mesma espera dos webhooks de saída. A tabela
// `erp_webhook_logs` não tem coluna de tentativa: a conta fica no texto do erro, que a tela já
// mostra, e a hora da próxima sai da criação do evento.
//
// Módulo puro: o vitest testa em src/lib/filaDoErp.test.ts.

/** As esperas do webhook-dispatcher: 1 min, 5 min, 30 min, 2 h e 12 h. */
const ESPERAS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000, 12 * 3_600_000];
export const MAX_TENTATIVAS = ESPERAS_MS.length + 1;

/** Como a linha fica enquanto o evento sai. Se a execução cair no meio, ninguém sabe se o ERP recebeu: não repete sozinha. */
export const ENVIO_SEM_DESFECHO = "O envio começou e não terminou. Confira no ERP se ele chegou.";

export interface EnvioNaFila {
  created_at: string;
  error_msg: string | null;
}

/** Quantas vezes o evento já tentou sair. */
export function tentativasFeitas(erro: string | null): number {
  return Number(/^Tentativa (\d+) de \d+: /.exec(erro ?? "")?.[1] ?? 0);
}

/** Já é hora de enviar (ou de tentar de novo)? */
export function chegouAVez(envio: EnvioNaFila, agora: number): boolean {
  const espera = ESPERAS_MS.slice(0, tentativasFeitas(envio.error_msg)).reduce((soma, e) => soma + e, 0);
  return Date.parse(envio.created_at) + espera <= agora;
}

/** Como a linha fica depois da falha: volta para a fila, ou para quando repetir não adianta. */
export function depoisDaFalha(envio: EnvioNaFila, motivo: string, definitiva: boolean): { status: "pending" | "failed"; error_msg: string } {
  if (definitiva) return { status: "failed", error_msg: motivo };
  const n = tentativasFeitas(envio.error_msg) + 1;
  return { status: n < MAX_TENTATIVAS ? "pending" : "failed", error_msg: `Tentativa ${n} de ${MAX_TENTATIVAS}: ${motivo}` };
}
