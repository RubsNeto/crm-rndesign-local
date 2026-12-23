import { describe, expect, it } from "vitest";
import { ESTADO_DA_ACAO, ROTULO_DA_ACAO, acaoPrincipal, jaPassou, outrasAcoes, situacaoDoLembrete } from "./reunioes";

describe("ações da reunião na Agenda", () => {
  it("antes da hora: Confirmar na agendada, e nada à vista na confirmada", () => {
    expect(acaoPrincipal("scheduled", false)).toBe("confirmar");
    expect(acaoPrincipal("confirmed", false)).toBeNull();
  });

  it("ninguém diz como foi uma reunião que ainda não começou (AOV-6)", () => {
    for (const status of ["scheduled", "confirmed"] as const) {
      expect(outrasAcoes(status, false)).toEqual(["remarcar", "cancelar"]);
    }
  });

  it("depois que começa, não se confirma mais: à vista fica Realizada, e Não veio vem primeiro no menu", () => {
    for (const status of ["scheduled", "confirmed"] as const) {
      expect(acaoPrincipal(status, true)).toBe("realizada");
      expect(outrasAcoes(status, true)).toEqual(["nao_veio", "remarcar", "cancelar"]);
    }
  });

  it("quem não veio: Remarcar à vista, e Realizada no menu para corrigir", () => {
    for (const comecou of [false, true]) {
      expect(acaoPrincipal("no_show", comecou)).toBe("remarcar");
      expect(outrasAcoes("no_show", comecou)).toEqual(["realizada"]);
    }
  });

  it("a realizada não tem ação; a cancelada só se exclui", () => {
    for (const comecou of [false, true]) {
      expect(acaoPrincipal("completed", comecou)).toBeNull();
      expect(outrasAcoes("completed", comecou)).toEqual([]);
      expect(acaoPrincipal("cancelled", comecou)).toBeNull();
      expect(outrasAcoes("cancelled", comecou)).toEqual(["excluir"]);
    }
  });

  it("o '...' não repete a ação à vista, e Cancelar fica por último", () => {
    for (const status of ["scheduled", "confirmed"] as const) {
      for (const comecou of [false, true]) {
        const resto = outrasAcoes(status, comecou);
        expect(resto).not.toContain(acaoPrincipal(status, comecou));
        expect(resto[resto.length - 1]).toBe("cancelar");
      }
    }
  });

  it("jaPassou compara o instante com agora", () => {
    const agora = new Date("2026-11-19T15:00:00Z");
    expect(jaPassou("2026-11-19T14:59:00Z", agora)).toBe(true);
    expect(jaPassou("2026-11-19T15:30:00Z", agora)).toBe(false);
  });

  it("o lembrete: nada antes da hora, enviado depois, e o motivo quando não saiu", () => {
    expect(situacaoDoLembrete({ reminder_sent_at: null, metadata: {} })).toEqual({ enviado: false, falha: null });
    expect(situacaoDoLembrete({ reminder_sent_at: "2026-11-19T12:00:00Z", metadata: {} })).toEqual({ enviado: true, falha: null });
    expect(situacaoDoLembrete({ reminder_sent_at: "2026-11-19T12:00:00Z", metadata: { reminder: { ok: true } } })).toEqual({ enviado: true, falha: null });
    // O servidor marca o horário antes de tentar: marcado não quer dizer enviado.
    expect(situacaoDoLembrete({
      reminder_sent_at: "2026-11-19T12:00:00Z", metadata: { reminder: { ok: false, motivo: "O contato está sem WhatsApp e sem e-mail." } },
    })).toEqual({ enviado: false, falha: "O lembrete não saiu. O contato está sem WhatsApp e sem e-mail." });
    expect(situacaoDoLembrete({ reminder_sent_at: null, metadata: { reminder: { ok: false, motivo: null } } }).falha).toBe("O lembrete não saiu.");
  });

  it("cada ação tem rótulo, e as que mudam o estado gravam o certo", () => {
    expect(ROTULO_DA_ACAO.nao_veio).toBe("Não veio");
    expect(ESTADO_DA_ACAO).toEqual({ confirmar: "confirmed", realizada: "completed", nao_veio: "no_show", cancelar: "cancelled" });
  });
});
