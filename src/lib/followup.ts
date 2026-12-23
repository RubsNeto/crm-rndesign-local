// As regras das etapas do follow-up que a tela mostra. Quem envia é o banco
// (reservar_followups) com a function followup-dispatcher.
import type { FollowupStep } from "@/hooks/useFollowup";

/** Pela Meta e pelo Zernio, depois disto sem o cliente escrever só sai modelo aprovado. */
const HORAS_DE_TEXTO_LIVRE = 24;

export type EtapaDaRegua = Pick<FollowupStep, "delay_hours" | "message_template" | "media_type" | "template_name">;
export type AvisoDaEtapa = "vazia" | "alemDoLimite" | "semModelo";

/** Uma hora é o mínimo: o banco trata zero como uma hora. */
export const horasDaEspera = (valor: number | string): number => Math.max(1, Math.round(Number(valor) || 0));

/**
 * O que impede cada etapa de sair; null quando nada impede. A etapa vazia é pulada e não conta
 * como tentativa. As esperas se somam, porque cada uma conta a partir da anterior.
 */
export function avisosDasEtapas(
  etapas: readonly EtapaDaRegua[], { tentativas, numeroOficial }: { tentativas: number; numeroOficial: boolean },
): (AvisoDaEtapa | null)[] {
  let feitas = 0;
  let horas = 0;
  return etapas.map((e) => {
    if (!e.message_template.trim() && !e.media_type && !e.template_name) return "vazia";
    horas += horasDaEspera(e.delay_hours);
    if (++feitas > Math.max(1, tentativas)) return "alemDoLimite";
    return numeroOficial && !e.template_name && horas >= HORAS_DE_TEXTO_LIVRE ? "semModelo" : null;
  });
}
