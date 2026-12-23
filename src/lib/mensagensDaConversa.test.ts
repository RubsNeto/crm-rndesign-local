import { describe, expect, it } from "vitest";
import type { Message } from "@/hooks/useConversations";
import { comEnvios, comMensagens, MENSAGENS_NA_TELA, SAINDO, type Envio } from "./mensagensDaConversa";

const mensagem = (id: string, minuto: number, extra: Partial<Message> = {}) =>
  ({ id, sent_at: `2026-12-21T10:${String(minuto).padStart(2, "0")}:00Z`, status: "sent", content: id, ...extra }) as Message;
const ids = (mensagens: readonly Message[]) => mensagens.map((m) => m.id);

describe("o que chega entra no lugar", () => {
  const antes = [mensagem("m1", 1), mensagem("m3", 3)];

  it("a nova entra pela hora, e a que já está na tela é trocada", () => {
    expect(ids(comMensagens(antes, [mensagem("m2", 2), mensagem("m4", 4)]))).toEqual(["m1", "m2", "m3", "m4"]);
    const lida = comMensagens(antes, [{ id: "m1", status: "read" } as Message]);
    expect(lida[0]).toMatchObject({ id: "m1", status: "read", content: "m1" });
    expect(lida).toHaveLength(2);
  });

  it("numa conversa cortada, a que é de antes do corte não aparece solta no topo", () => {
    const cheia = Array.from({ length: MENSAGENS_NA_TELA }, (_, i) =>
      ({ ...mensagem(`m${i}`, 0), sent_at: new Date(Date.UTC(2026, 11, 21) + i * 60_000).toISOString() }));
    const antiga = { ...mensagem("antiga", 0), sent_at: "2026-01-01T00:00:00.000Z", status: "read" };
    expect(comMensagens(cheia, [antiga])).toHaveLength(MENSAGENS_NA_TELA);
    // Numa conversa inteira na tela, ela entra: é só uma mensagem que chegou atrasada.
    expect(ids(comMensagens(cheia.slice(1), [antiga]))[0]).toBe("antiga");
  });
});

describe("o que está saindo", () => {
  const envio = (id: string, extra: Partial<Envio> = {}): Envio =>
    ({ id, texto: `texto ${id}`, nota: false, quando: "2026-12-21T10:30:00Z", falha: null, semInternet: false, ...extra });

  it("fica no fim, com o que a pessoa escreveu, até o banco ter a mensagem", () => {
    const [, nova] = comEnvios([mensagem("m1", 1)], [envio("e1")]);
    expect(nova).toMatchObject({ id: "e1", direction: "outbound", content: "texto e1", status: SAINDO, sent_at: "2026-12-21T10:30:00Z" });
    expect(nova.soAqui).toBeDefined();
    // O banco já tem: aparece uma vez, a do banco.
    expect(comEnvios([mensagem("e1", 1)], [envio("e1")])).toEqual([mensagem("e1", 1)]);
  });

  it("a que não chegou ao servidor fica com o motivo", () => {
    const [m] = comEnvios([], [envio("e1", { falha: "Confira a sua conexão e tente de novo.", nota: true })]);
    expect(m).toMatchObject({ status: "failed", erro_do_envio: "Confira a sua conexão e tente de novo.", is_internal_note: true });
  });

  it("a que falhou no provedor e está indo de novo fica no lugar dela", () => {
    const falhou = mensagem("m1", 1, { status: "failed", erro_do_envio: "Sem conexão." });
    const tela = comEnvios([falhou, mensagem("m2", 2)], [envio("m1")]);
    expect(tela.map((m) => [m.id, m.status])).toEqual([["m1", SAINDO], ["m2", "sent"]]);
    // Falhou outra vez: volta a mostrar a falha.
    expect(comEnvios([falhou], [envio("m1", { falha: "Sem conexão." })])[0].status).toBe("failed");
  });
});
