import { FUSO, diaDeBrasilia } from "@/lib/painel";
import { ANOS_DA_PREVISAO } from "@/lib/previsaoDeFechamento";

/**
 * O campo de data e hora (`datetime-local`) no relógio de Brasília: quem está em outro fuso vê e
 * grava a mesma hora que a equipe.
 */

const formatoDoCampo = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** "2026-11-20T12:00": o instante no relógio de Brasília, no formato do campo. */
export function paraInputLocal(d: Date): string {
  const partes = formatoDoCampo.formatToParts(d);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}T${parte("hour")}:${parte("minute")}`;
}

/**
 * O que o campo aceita, em `min` e `max`: do ano 2000 ao fim do quinto ano à frente, como a
 * previsão do negócio. Sem o `max`, o navegador deixa digitar ano com cinco números.
 */
export function limitesDoCampo(agora: Date = new Date()): { min: string; max: string } {
  return { min: "2000-01-01T00:00", max: `${Number(diaDeBrasilia(agora).slice(0, 4)) + ANOS_DA_PREVISAO}-12-31T23:59` };
}

/**
 * O valor do campo lido como hora de Brasília (-03:00 fixo: sem horário de verão desde 2019).
 * Vazio, pela metade ou fora dos limites: null, e quem chama pede para conferir.
 */
export function deInputLocal(valor: string, agora: Date = new Date()): Date | null {
  const { min, max } = limitesDoCampo(agora);
  // Com quatro números no ano, comparar o texto é comparar a data.
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor) || valor < min || valor > max) return null;
  const data = new Date(`${valor}:00-03:00`);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** O navegador está noutro fuso: o campo avisa que a hora é a de Brasília. */
export function foraDeBrasilia(agora: Date = new Date()): boolean {
  return agora.getTimezoneOffset() !== 180;
}
