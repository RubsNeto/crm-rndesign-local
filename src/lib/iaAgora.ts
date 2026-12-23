import { dentroDoHorario, proximaAbertura } from "../../supabase/functions/_shared/horario.ts";

interface IaDaEmpresa {
  is_active: boolean | null;
  working_hours: unknown;
}

const FUSO_PADRAO = "America/Sao_Paulo";

/** "hoje", "amanhã" ou o dia da semana, no fuso da empresa. */
function queDia(quando: Date, agora: Date, fuso: string): string {
  const dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: fuso });
  if (dia(quando) === dia(agora)) return "hoje";
  if (dia(quando) === dia(new Date(agora.getTime() + 24 * 60 * 60_000))) return "amanhã";
  return quando.toLocaleDateString("pt-BR", { timeZone: fuso, weekday: "long" }).replace("-feira", "");
}

/**
 * Por que a IA não responde agora uma conversa que está com ela. null: ela responde.
 * Usa o mesmo horário do servidor, que retoma sozinho quem escreveu com ela fora.
 */
export function avisoDaIA(
  ia: IaDaEmpresa | null | undefined,
  numero: { ai_enabled: boolean } | null | undefined,
  fuso: string | null | undefined,
  agora = new Date(),
): string | null {
  if (ia === undefined) return null;
  if (!ia?.is_active) return "A IA está desligada";
  if (numero && !numero.ai_enabled) return "A IA está desligada neste número";
  const daEmpresa = fuso || FUSO_PADRAO;
  if (dentroDoHorario(ia.working_hours, daEmpresa, agora)) return null;
  const volta = proximaAbertura(ia.working_hours, daEmpresa, agora);
  // Nenhum dia aberto na semana: não há quando prometer.
  if (volta.getTime() <= agora.getTime()) return "IA fora do horário";
  const hora = volta.toLocaleTimeString("pt-BR", { timeZone: daEmpresa, hour: "2-digit", minute: "2-digit" });
  return `IA fora do horário. Volta ${queDia(volta, agora, daEmpresa)} às ${hora}`;
}
