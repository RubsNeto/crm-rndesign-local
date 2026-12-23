import { describe, expect, it } from "vitest";
import {
  formatWaitingTime, slaApplies, slaStatus,
  type ConversationForSla, type SlaConfigLite,
} from "@/lib/sla";

const config: SlaConfigLite = {
  first_response_minutes: 30,
  resolution_hours: 24,
  alert_threshold_percent: 80,
  active_channels: ["whatsapp", "instagram"],
  is_active: true,
};

const agora = new Date("2026-07-31T12:00:00Z");

/** O cliente espera há tantos minutos; null, ninguém espera. */
function conversa(esperaHa: number | null, mais: Partial<ConversationForSla> = {}): ConversationForSla {
  return {
    status: "human_takeover",
    channel: "whatsapp",
    aguardando_desde: esperaHa === null ? null : new Date(agora.getTime() - esperaHa * 60_000).toISOString(),
    ...mais,
  };
}

describe("slaApplies", () => {
  it("respeita canal e is_active", () => {
    expect(slaApplies(config, "whatsapp")).toBe(true);
    expect(slaApplies(config, "telegram")).toBe(false);
    expect(slaApplies({ ...config, is_active: false }, "whatsapp")).toBe(false);
    expect(slaApplies(null, "whatsapp")).toBe(false);
  });

  it("sem active_channels configurado, vale o default whatsapp", () => {
    expect(slaApplies({ ...config, active_channels: null }, "whatsapp")).toBe(true);
    expect(slaApplies({ ...config, active_channels: null }, "instagram")).toBe(false);
  });
});

describe("slaStatus", () => {
  it.each([
    [10, "ok"],
    [25, "warning"],
    [30, "breached"],
    [60, "breached"],
  ])("esperando há %i minutos, com limite de 30: %s", (minutos, level) => {
    expect(slaStatus(conversa(minutos), config, agora)).toEqual({ level, waitingMinutes: minutos });
  });

  it("ninguém espera, conversa encerrada ou canal fora do SLA: nada a mostrar", () => {
    expect(slaStatus(conversa(null), config, agora)).toBeNull();
    expect(slaStatus(conversa(60, { status: "closed" }), config, agora)).toBeNull();
    expect(slaStatus(conversa(60, { channel: "telegram" }), config, agora)).toBeNull();
  });
});

describe("formatWaitingTime", () => {
  it("formata minutos, horas e dias de espera", () => {
    expect(formatWaitingTime(7)).toBe("7min");
    expect(formatWaitingTime(65)).toBe("1h05");
    expect(formatWaitingTime(120)).toBe("2h");
    expect(formatWaitingTime(26 * 60)).toBe("26h");
  });
});
