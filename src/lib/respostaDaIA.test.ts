// Quando a IA responde e quando passa a conversa para a equipe (_shared/respostaDaIA.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import { chamarAIA, deveResponder, type MensagemRecente, passarParaAEquipe, responderComIA } from "../../supabase/functions/_shared/respostaDaIA";

const m = (id: string, mais: Partial<MensagemRecente> = {}): MensagemRecente => ({ id, direction: "inbound", content: "Oi", is_internal_note: false, origem: null, ...mais });
const foto = (id: string) => m(id, { content: null });

// As mais novas vêm primeiro.
describe("deveResponder", () => {
  it("numa rajada, só a última", () => {
    const rajada = [m("3"), m("2"), m("1")];
    expect(rajada.map((x) => deveResponder(rajada, x.id))).toEqual([true, false, false]);
  });
  it("foto sem legenda depois de um texto: responde, lendo o texto", () => {
    expect(deveResponder([foto("2"), m("1")], "2")).toBe(true);
  });
  it("só foto sem legenda: fica calada", () => {
    expect(deveResponder([foto("2"), m("r", { direction: "outbound" }), m("1")], "2")).toBe(false);
    expect(deveResponder([foto("1")], "1")).toBe(false);
  });
  it("saudação automática do WhatsApp não conta como resposta", () => {
    expect(deveResponder([foto("2"), m("s", { direction: "outbound", origem: "celular" }), m("1")], "2")).toBe(true);
  });
  it("nota interna no meio não atrapalha", () => {
    expect(deveResponder([m("n", { is_internal_note: true }), m("1")], "1")).toBe(true);
  });
});

describe("responderComIA", () => {
  const chegou = new Date("2026-12-21T12:00:00Z");
  const portas = (passou = 0) => ({ esperar: vi.fn(async () => {}), chamarIA: vi.fn(async () => {}), esperaMs: 8000, agora: () => chegou.getTime() + passou });
  const banco = (status: string) => bancoFalso((p) => (p.tabela === "conversations" ? { status } : [m("1")])).admin;

  it("espera a pessoa terminar de escrever e chama a IA", async () => {
    const p = portas();
    await responderComIA(banco("ai_active"), "conv-1", "1", chegou, p);
    expect(p.esperar).toHaveBeenCalledWith(8000);
    expect(p.chamarIA).toHaveBeenCalledWith("conv-1");
  });
  it("o tempo gasto transcrevendo o áudio já conta", async () => {
    const p = portas(10_000);
    await responderComIA(banco("ai_active"), "conv-1", "1", chegou, p);
    expect(p.esperar).not.toHaveBeenCalled();
    expect(p.chamarIA).toHaveBeenCalled();
  });
  it("alguém da equipe assumiu enquanto esperava: a IA não fala", async () => {
    const p = portas();
    await responderComIA(banco("human_takeover"), "conv-1", "1", chegou, p);
    expect(p.chamarIA).not.toHaveBeenCalled();
  });
  it("chegou outra mensagem enquanto esperava: quem responde é ela", async () => {
    const p = portas();
    await responderComIA(bancoFalso((q) => (q.tabela === "conversations" ? { status: "ai_active" } : [m("2"), m("1")])).admin, "conv-1", "1", chegou, p);
    expect(p.chamarIA).not.toHaveBeenCalled();
  });
});

describe("chamarAIA", () => {
  const responde = (r: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(r));
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("respondeu: nenhuma falha", async () => {
    responde(async () => Response.json({ ok: true }));
    expect(await chamarAIA("conv-1")).toBeNull();
  });
  it("a falha traz o código e a frase que a equipe pode ler", async () => {
    responde(async () => Response.json({ error: "Os créditos de IA do projeto acabaram." }, { status: 402 }));
    expect(await chamarAIA("conv-1")).toEqual({ status: 402, motivo: "Os créditos de IA do projeto acabaram." });
  });
  it("resposta que não é nossa, ou nenhuma, vira uma frase simples", async () => {
    responde(async () => new Response("<html>Bad gateway</html>", { status: 502 }));
    expect(await chamarAIA("conv-1")).toEqual({ status: 502, motivo: "A IA não conseguiu responder." });
    responde(async () => { throw new TypeError("fetch failed"); });
    expect(await chamarAIA("conv-1")).toEqual({ status: 0, motivo: "A IA não conseguiu responder." });
  });
});

describe("passarParaAEquipe", () => {
  const conversa = { id: "conv-1", orgId: "org-1", contactId: "c1", dealId: null };
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => vi.restoreAllMocks());

  it("passa com o motivo e deixa anotado no contato", async () => {
    const b = bancoFalso(() => null, { passar_para_a_equipe: () => true });
    expect(await passarParaAEquipe(b.admin, conversa, "O cliente pediu uma pessoa.")).toBe(true);
    expect(b.chamadas[0]).toEqual(["passar_para_a_equipe", { p_conversa: "conv-1", p_motivo: "O cliente pediu uma pessoa." }]);
    expect(JSON.stringify(b.pedidos)).toContain("O cliente pediu uma pessoa.");
  });
  it("já estava com a equipe: não anota de novo", async () => {
    const b = bancoFalso(() => null, { passar_para_a_equipe: () => false });
    expect(await passarParaAEquipe(b.admin, conversa, "x")).toBe(false);
    expect(b.pedidos).toEqual([]);
  });
  it("o banco falhou: lança, porque a IA continuaria na conversa", async () => {
    const b = bancoFalso(() => null, { passar_para_a_equipe: () => new Error("fora do ar") });
    await expect(passarParaAEquipe(b.admin, conversa, "x")).rejects.toThrow("não passou para a equipe");
  });
});
