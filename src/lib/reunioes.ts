import type { AppointmentStatus } from "@/hooks/useAgenda";

/** O que dá para fazer com uma reunião na Agenda. */
export type AcaoDaReuniao = "confirmar" | "realizada" | "remarcar" | "nao_veio" | "cancelar" | "excluir";

export const ROTULO_DA_ACAO: Record<AcaoDaReuniao, string> = {
  confirmar: "Confirmar",
  realizada: "Realizada",
  remarcar: "Remarcar",
  nao_veio: "Não veio",
  cancelar: "Cancelar",
  excluir: "Excluir",
};

/** O estado que cada ação grava. Remarcar abre a janela da reunião e Excluir apaga: não mudam o estado aqui. */
export const ESTADO_DA_ACAO: Record<Exclude<AcaoDaReuniao, "remarcar" | "excluir">, AppointmentStatus> = {
  confirmar: "confirmed",
  realizada: "completed",
  nao_veio: "no_show",
  cancelar: "cancelled",
};

/** O instante já chegou. Com o início da reunião: ela já começou. */
export function jaPassou(instante: string, agora: Date = new Date()): boolean {
  return new Date(instante).getTime() <= agora.getTime();
}

/**
 * A ação que fica à vista na linha (decisão de 19/11): confirmar a reunião agendada e,
 * depois que ela começa, dizer que aconteceu. Antes da hora não dá para saber: a confirmada
 * só espera. Quem não veio, a equipe chama de novo. Realizada e cancelada não têm ação à vista.
 */
export function acaoPrincipal(status: AppointmentStatus, comecou: boolean): "confirmar" | "realizada" | "remarcar" | null {
  if (status === "no_show") return "remarcar";
  if (status !== "scheduled" && status !== "confirmed") return null;
  if (comecou) return "realizada";
  return status === "scheduled" ? "confirmar" : null;
}

/**
 * O resto vai no "...", na ordem de uso, sem repetir a ação à vista. "Não veio" só aparece
 * depois que a reunião começa; Cancelar fica por último, porque pede confirmação. "Não compareceu"
 * também é marcado sozinho quando ninguém diz como foi: por isso dá para corrigir. Só a cancelada
 * se exclui: cancelar já tirou a reunião do calendário conectado.
 */
export function outrasAcoes(status: AppointmentStatus, comecou: boolean): AcaoDaReuniao[] {
  if (status === "scheduled" || status === "confirmed") {
    return comecou ? ["nao_veio", "remarcar", "cancelar"] : ["remarcar", "cancelar"];
  }
  if (status === "no_show") return ["realizada"];
  if (status === "cancelled") return ["excluir"];
  return [];
}

/** O que o servidor gravou sobre o lembrete da reunião. */
type Lembrete = { ok?: boolean; motivo?: string | null };

/** O lembrete saiu? E, quando não saiu, a frase com o motivo. Antes da hora, nada. */
export function situacaoDoLembrete(reuniao: { reminder_sent_at: string | null; metadata: unknown }): { enviado: boolean; falha: string | null } {
  const aviso = (reuniao.metadata as { reminder?: Lembrete } | null)?.reminder;
  if (aviso?.ok === false) return { enviado: false, falha: ["O lembrete não saiu.", aviso.motivo].filter(Boolean).join(" ") };
  return { enviado: !!reuniao.reminder_sent_at, falha: null };
}
