import type { TomEstado } from "@/components/via";
import { ACTIONS, type AutomationLog } from "@/hooks/useAutomations";

/**
 * O histórico de uma automação em palavras da tela. O automation-dispatcher grava `queued`,
 * `processing`, `ok` ou `error`, e em `result` o que cada ação fez.
 */
type Execucao = Pick<AutomationLog, "status" | "result" | "error_msg">;
interface Resultado {
  skipped?: string;
  actions?: { type?: string; msg?: string }[];
}

const resultado = (e: Execucao) => (e.result ?? {}) as Resultado;

export function situacaoDaExecucao(e: Execucao): { tom: TomEstado; rotulo: string } {
  if (e.status === "queued" || e.status === "processing") return { tom: "andamento", rotulo: "Na fila" };
  if (e.status !== "ok" && e.status !== "success") return { tom: "erro", rotulo: "Erro" };
  return resultado(e).skipped ? { tom: "neutro", rotulo: "Pulada" } : { tom: "sucesso", rotulo: "Sucesso" };
}

const PULOU: Record<string, string> = {
  conditions: "As condições não bateram.",
  inactive: "A automação estava desligada.",
};

/** O que cada ação disse, com o nome que ela tem no construtor. */
export function detalheDaExecucao(e: Execucao): string {
  const { skipped, actions } = resultado(e);
  if (skipped && PULOU[skipped]) return PULOU[skipped];
  const frases = (actions ?? []).flatMap((a) => {
    if (!a.msg) return [];
    const nome = ACTIONS.find((x) => x.value === a.type)?.label;
    return [nome ? `${nome}: ${a.msg}.` : `${a.msg}.`];
  });
  return frases.length > 0 ? frases.map((f) => f.replace(/\.\.$/, ".")).join(" ") : e.error_msg ?? "";
}
