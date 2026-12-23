// O que impede uma etapa do follow-up de sair. A conta do envio é a do banco (reservar_followups).
import { describe, expect, it } from "vitest";
import { avisosDasEtapas, horasDaEspera, type EtapaDaRegua } from "./followup";

const etapa = (delay_hours: number, extra: Partial<EtapaDaRegua> = {}): EtapaDaRegua =>
  ({ delay_hours, message_template: "Oi", media_type: null, template_name: null, ...extra });
const VAZIA = { message_template: "  " };
const avisos = (etapas: EtapaDaRegua[], tentativas = 5, numeroOficial = true) => avisosDasEtapas(etapas, { tentativas, numeroOficial });

describe("horasDaEspera", () => {
  it.each([["24", 24], ["0", 1], ["", 1], ["-3", 1], ["1.6", 2], [48, 48]])("%s vira %s", (valor, horas) => {
    expect(horasDaEspera(valor)).toBe(horas);
  });
});

describe("avisosDasEtapas", () => {
  it("as esperas se somam: a que passa de 24 horas precisa de modelo, a de antes não", () => {
    expect(avisos([etapa(20), etapa(4), etapa(1)])).toEqual([null, "semModelo", "semModelo"]);
  });
  it("com o modelo escolhido, a etapa sai; e no número do QR code não há modelo", () => {
    expect(avisos([etapa(24, { template_name: "oi" }), etapa(24)])).toEqual([null, "semModelo"]);
    expect(avisos([etapa(24), etapa(24)], 5, false)).toEqual([null, null]);
  });
  it("a etapa vazia é pulada: não conta como tentativa nem soma a espera", () => {
    expect(avisos([etapa(30, VAZIA), etapa(2), etapa(2)], 2)).toEqual(["vazia", null, null]);
  });
  it("só o anexo ou só o modelo já são uma mensagem", () => {
    expect(avisos([etapa(1, { ...VAZIA, media_type: "image" }), etapa(1, { ...VAZIA, template_name: "oi" })])).toEqual([null, null]);
  });
  it("a que passa do número de tentativas não sai, com ou sem modelo", () => {
    expect(avisos([etapa(1), etapa(1), etapa(24, { template_name: "oi" })], 2)).toEqual([null, null, "alemDoLimite"]);
    // Zero tentativas o banco trata como uma.
    expect(avisos([etapa(1), etapa(1)], 0)).toEqual([null, "alemDoLimite"]);
  });
});
