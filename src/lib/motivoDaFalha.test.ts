// Por que a mensagem não saiu, em português (_shared/motivoDaFalha.ts).
import { describe, expect, it } from "vitest";
import {
  motivoDaEvolution, motivoDaMeta, motivoDaRede, motivoDoZernio, motivoSemResposta, soDestaPessoa, soDestaPessoaNoZernio,
} from "../../supabase/functions/_shared/motivoDaFalha";

describe("motivos", () => {
  it("Meta: pelo código, nunca pelo texto em inglês", () => {
    expect(motivoDaMeta(131047, "Re-engagement message")).toContain("envie um modelo aprovado");
    expect(motivoDaMeta("131026")).toContain("não recebe mensagens pelo WhatsApp");
    expect(motivoDaMeta(999, "Odd error")).toBe("A Meta não aceitou o envio (código 999): Odd error");
    expect(motivoDaMeta(undefined, "")).toBe("A Meta não aceitou o envio.");
  });
  it("Evolution: número sem WhatsApp, número desconectado e chave recusada", () => {
    expect(motivoDaEvolution(400, { response: { message: [{ exists: false }] } })).toBe("Este número não tem WhatsApp.");
    expect(motivoDaEvolution(500, { response: { message: "Error: Connection Closed" } })).toContain("está desconectado");
    expect(motivoDaEvolution(401, {})).toContain("não aceitou a chave");
    expect(motivoDaEvolution(404, null)).toContain("não encontrou o WhatsApp");
    expect(motivoDaEvolution(422, {})).toBe("O servidor Evolution não aceitou o envio (422).");
  });
  it("Zernio: o código dele, o da rede social ou o que ele disse", () => {
    expect(motivoDoZernio("instagram", 409, { code: "not_thread_owner" })).toContain("Outro aplicativo está com esta conversa");
    expect(motivoDoZernio("whatsapp", 400, { error: "x", platformError: { code: 131047 } })).toContain("modelo aprovado");
    expect(motivoDoZernio("instagram", 403, { error: "x", platformError: { code: 10 } })).toContain("Neste canal, só dá para responder depois que ele escrever");
    expect(motivoDoZernio("telegram", 402, {})).toContain("problema de pagamento");
    expect(motivoDoZernio("telegram", 400, { error: "Bad chat" })).toBe("O Zernio não aceitou o envio: Bad chat");
    expect(motivoDoZernio("telegram", 418, null)).toBe("O Zernio não aceitou o envio (418).");
  });
  it("erro do lado do Zernio: pode ter chegado", () => {
    expect(motivoDoZernio("whatsapp", 502, { platformError: { code: 1 } })).toContain("Veja se ela chegou ao cliente");
    expect(motivoSemResposta("o Zernio", false)).toBe("Não foi possível falar com o Zernio. Espere um pouco e tente de novo.");
  });
  it("aviso de que não foi entregue, numa rede sem código conhecido", () => {
    expect(motivoDaRede("tiktok", { title: "Blocked" })).toBe("A mensagem não foi entregue: Blocked");
    expect(motivoDaRede("tiktok", null)).toBe("A mensagem não foi entregue.");
  });
  it("nenhum motivo tem travessão nem código em inglês solto", () => {
    const todos = [4, 190, 368, 80007, 130429, 130472, 131021, 131026, 131031, 131042, 131047, 131048, 131049, 131050, 131056, 131062, 132001, 132015, 132016, 133010]
      .map((c) => motivoDaMeta(c, "english detail"));
    for (const m of todos) expect(m).not.toMatch(/[—–]|english|código/);
  });
});

describe("a falha é só desta pessoa?", () => {
  it("Meta", () => {
    expect([131026, 131047, 131050, 131062].every(soDestaPessoa)).toBe(true);
    expect([190, 131031, 131042, 131048, 132001, undefined].some(soDestaPessoa)).toBe(false);
  });
  it("Zernio: o código da Meta no WhatsApp, a janela de 24 h no Instagram e quem pediu para não receber", () => {
    expect(soDestaPessoaNoZernio("whatsapp", { platformError: { code: 131026 } })).toBe(true);
    expect(soDestaPessoaNoZernio("instagram", { platformError: { code: 10 } })).toBe(true);
    expect(soDestaPessoaNoZernio("instagram", { code: "recipient_opted_out" })).toBe(true);
    expect(soDestaPessoaNoZernio("whatsapp", { platformError: { code: 10 } })).toBe(false);
    expect(soDestaPessoaNoZernio("whatsapp", { code: "account_parked" })).toBe(false);
  });
});
