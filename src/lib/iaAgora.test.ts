import { describe, expect, it } from "vitest";
import { avisoDaIA } from "./iaAgora";

/** Por que a IA não responde agora. O horário é o mesmo do servidor. */
const SP = "America/Sao_Paulo";
const dia = { enabled: true, start: "08:00", end: "18:00" };
const fechado = { ...dia, enabled: false };
const semana = { mon: dia, tue: dia, wed: dia, thu: dia, fri: dia, sat: fechado, sun: fechado };
const ia = { is_active: true, working_hours: semana };
/** 21/12/2026 foi uma segunda-feira. */
const as = (hora: string, d = 21) => new Date(`2026-12-${d}T${hora}:00-03:00`);

describe("avisoDaIA", () => {
  it("dentro do horário, com ela ligada, não há o que avisar", () => {
    expect(avisoDaIA(ia, { ai_enabled: true }, SP, as("10:00"))).toBeNull();
    // Sem número (conversa de antes das contas) vale o geral.
    expect(avisoDaIA(ia, undefined, SP, as("10:00"))).toBeNull();
  });

  it("desligada na empresa ou no número, diz onde", () => {
    expect(avisoDaIA({ ...ia, is_active: false }, { ai_enabled: true }, SP, as("10:00"))).toBe("A IA está desligada");
    expect(avisoDaIA(null, { ai_enabled: true }, SP, as("10:00"))).toBe("A IA está desligada");
    expect(avisoDaIA(ia, { ai_enabled: false }, SP, as("10:00"))).toBe("A IA está desligada neste número");
  });

  it.each([
    ["antes de abrir", as("06:30"), "IA fora do horário. Volta hoje às 08:00"],
    ["depois de fechar", as("20:00"), "IA fora do horário. Volta amanhã às 08:00"],
    ["na sexta à noite, a volta é na segunda", as("20:00", 25), "IA fora do horário. Volta segunda às 08:00"],
  ])("%s, diz quando ela volta", (_caso, agora, esperado) => {
    expect(avisoDaIA(ia, { ai_enabled: true }, SP, agora)).toBe(esperado);
  });

  it("o horário é o da empresa, e não o de quem olha", () => {
    // 07:30 em Brasília são 06:30 em Manaus.
    expect(avisoDaIA(ia, null, "America/Manaus", as("08:30"))).toBe("IA fora do horário. Volta hoje às 08:00");
    expect(avisoDaIA(ia, null, null, as("08:30"))).toBeNull();
  });

  it("sem nenhum dia aberto, não promete a volta", () => {
    const nunca = Object.fromEntries(Object.keys(semana).map((d) => [d, fechado]));
    expect(avisoDaIA({ is_active: true, working_hours: nunca }, null, SP, as("10:00"))).toBe("IA fora do horário");
  });

  it("enquanto a configuração não chega, não diz que está desligada", () => {
    expect(avisoDaIA(undefined, null, SP, as("10:00"))).toBeNull();
  });
});
