// Mensagem que sai de uma conversa (_shared/entrega.ts): o que é mandado, o que fica
// gravado e a tentativa de novo.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bancoFalso, type Responder } from "@/test/bancoFalso";
import {
  enviarModeloNaConversa, enviarNaConversa, reenviarNaConversa, type ConversaParaEnvio,
} from "../../supabase/functions/_shared/entrega";
import type { ModeloPronto } from "../../supabase/functions/_shared/templateWhatsapp";

AbortSignal.timeout ??= () => new AbortController().signal;

const CONTA = {
  id: "conta-1", org_id: "org-1", provider: "zernio", channel: "whatsapp", label: "Vendas", role: "ambos", is_active: true, zernio_account_id: "acc-1",
};
const conversa: ConversaParaEnvio = {
  id: "conv-1", org_id: "org-1", provider: "zernio", phone_number: "5511987654321", channel: "whatsapp",
  provider_conversation_id: "z-1", channel_account_id: "conta-1", is_demo: false,
};
const LINK = "https://arquivos.exemplo/voz.mp3?token=1";
const TEXTO = "Oi! Posso te ajudar com o pedido?";

const banco = (responder: Responder = () => null) => {
  const falso = bancoFalso((p) => {
    const dado = responder(p);
    if (dado) return dado;
    if (p.tabela === "channel_accounts") return CONTA;
    if (p.tabela === "zernio_configs") return { api_key: "z", profile_id: "p" };
    if (p.tabela === "conversation_messages" && p.acao === "insert") return { id: "msg-1" };
    return null;
  });
  const storage = { from: () => ({
    upload: vi.fn(async () => ({ error: null })),
    createSignedUrl: async () => ({ data: { signedUrl: LINK }, error: null }),
  }) };
  return { ...falso, admin: Object.assign(falso.admin, { storage }) as typeof falso.admin };
};

let respostas: (Response | Error)[] = [];
let corpos: Record<string, unknown>[] = [];
const aceita = (messageId: string, mais = {}) => respostas.push(new Response(JSON.stringify({ data: { messageId, ...mais } })));
const recusa = (corpo: unknown, status = 400) => respostas.push(new Response(JSON.stringify(corpo), { status }));

beforeEach(() => {
  respostas = [];
  corpos = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    corpos.push(JSON.parse(String(init.body)));
    const r = respostas.shift() ?? new Error("chamada a mais");
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("enviarNaConversa", () => {
  it("grava a mensagem de quem escreveu e sobe a conversa na lista", async () => {
    aceita("m1");
    const b = banco();
    expect(await enviarNaConversa(b.admin, conversa, { texto: TEXTO, sent_by: "u1" })).toMatchObject({ ok: true, providerMessageId: "m1", mensagemId: "msg-1", comoAudio: false });
    expect(b.gravados("conversation_messages")).toEqual([
      expect.objectContaining({ conversation_id: "conv-1", org_id: "org-1", content: TEXTO, sent_by: "u1", provider_message_id: "m1", status: "sent", erro_do_envio: null }),
    ]);
    expect(b.gravados("conversations", "update")).toEqual([expect.objectContaining({ last_message_preview: TEXTO })]);
  });

  it("com o id da tela, a mensagem nasce com ele, e a linha gravada volta inteira", async () => {
    aceita("m1");
    const gravada = { id: "da-tela", content: TEXTO, status: "sent" };
    const b = banco((p) => (p.tabela === "conversation_messages" && p.acao === "insert" ? gravada : null));
    expect(await enviarNaConversa(b.admin, conversa, { id: "da-tela", texto: TEXTO })).toMatchObject({ mensagemId: "da-tela", mensagem: gravada });
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ id: "da-tela" });
  });

  it("o aviso do provedor chegou antes: a que já entrou é corrigida e fica com o id dela", async () => {
    aceita("m1");
    const repetida = Object.assign(new Error("repetida"), { code: "23505" });
    const b = banco((p) => (p.tabela !== "conversation_messages" ? null : p.acao === "insert" ? repetida : { id: "do-aviso", content: TEXTO }));
    expect(await enviarNaConversa(b.admin, conversa, { id: "da-tela", texto: TEXTO, sent_by: "u1" })).toMatchObject({ ok: true, mensagemId: "do-aviso" });
    const [corrigida] = b.gravados("conversation_messages", "update");
    expect(corrigida).toMatchObject({ sent_by: "u1", origem: null });
    expect(corrigida).not.toHaveProperty("id");
  });

  it("a que não saiu fica na conversa com o motivo, e a lista não muda", async () => {
    recusa({ error: "x", platformError: { code: 131047 } });
    const b = banco();
    const r = await enviarNaConversa(b.admin, conversa, { texto: TEXTO });
    expect(r).toMatchObject({ ok: false, codigo: 131047, mensagemId: "msg-1" });
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ status: "failed", erro_do_envio: expect.stringContaining("modelo aprovado") });
    expect(b.gravados("conversations", "update")).toEqual([]);
  });

  it("canal removido: diz isso, sem chamar ninguém", async () => {
    const b = banco((p) => (p.tabela === "channel_accounts" ? [] : null));
    expect((await enviarNaConversa(b.admin, conversa, { texto: TEXTO })).motivo).toContain("desligado ou foi removido");
    expect(corpos).toEqual([]);
  });

  it("saiu e não gravou: avisa, para ninguém mandar de novo", async () => {
    aceita("m1");
    const b = banco((p) => (p.tabela === "conversation_messages" ? new Error("fora do ar") : null));
    expect(await enviarNaConversa(b.admin, conversa, { texto: TEXTO })).toMatchObject({ ok: true, semRegistro: true });
  });

  it("conversa de exemplo: nada sai, e fica como enviada", async () => {
    const b = banco();
    expect(await enviarNaConversa(b.admin, { ...conversa, is_demo: true }, { id: "da-tela", texto: TEXTO }))
      .toMatchObject({ ok: true, simulada: true, mensagem: { id: "msg-1" } });
    expect(corpos).toEqual([]);
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ id: "da-tela", is_demo: true, status: "sent" });
  });

  it("arquivo: grava onde ele está, com a legenda na prévia", async () => {
    aceita("m1");
    const b = banco();
    await enviarNaConversa(b.admin, conversa, { texto: "Segue", arquivo: { tipo: "document", link: LINK, guardado: "org-1/followup/x.pdf", nome: "x.pdf" } });
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ type: "document", media_url: "org-1/followup/x.pdf", content: "Segue" });
    expect(b.gravados("conversations", "update")[0]).toMatchObject({ last_message_preview: "📎 Segue" });
  });
});

// B-20: a resposta da IA sai em áudio quando há áudio, e nunca se perde por causa dele.
describe("resposta em áudio", () => {
  const voz = new Uint8Array([1, 2, 3]);

  it("vai uma vez só, sem o texto; a conversa guarda o áudio e o que ele diz", async () => {
    aceita("audio-1");
    const b = banco();
    expect(await enviarNaConversa(b.admin, conversa, { texto: TEXTO, voz, is_from_ai: true })).toMatchObject({ ok: true, comoAudio: true, providerMessageId: "audio-1" });
    expect(corpos).toEqual([{ accountId: "acc-1", attachmentUrl: LINK, attachmentType: "audio" }]);
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ type: "audio", content: TEXTO, is_from_ai: true, media_url: expect.stringMatching(/^org-1\/.*\.mp3$/) });
  });

  it.each([
    ["recusado", () => recusa({ error: "unsupported media" })],
    ["sem resposta", () => respostas.push(new Error("rede fora"))],
  ])("áudio %s: vai em texto", async (_caso, falhar) => {
    falhar();
    aceita("texto-1");
    const b = banco();
    expect(await enviarNaConversa(b.admin, conversa, { texto: TEXTO, voz })).toMatchObject({ ok: true, comoAudio: false, providerMessageId: "texto-1" });
    expect(corpos[1]).toEqual({ accountId: "acc-1", message: TEXTO });
    expect(b.gravados("conversation_messages")).toHaveLength(1);
    expect(b.gravados("conversation_messages")[0]).not.toHaveProperty("media_url");
  });
});

describe("enviarModeloNaConversa", () => {
  const modelo = {
    canal: { provider: "zernio", zernio: { api_key: "z", profile_id: "p", account_id: "acc-1" } },
    template: { nome: "retomada", idioma: "pt_BR" }, params: ["Ana"], texto: "Oi Ana, podemos retomar?",
  } satisfies ModeloPronto;

  it("guarda a conversa que nasceu no Zernio: sem ela, a resposta seguinte não sairia", async () => {
    aceita("m1", { conversationId: "z-nova" });
    const b = banco();
    await enviarModeloNaConversa(b.admin, { ...conversa, provider_conversation_id: null }, modelo);
    expect(b.gravados("conversations", "update")[0]).toMatchObject({ provider_conversation_id: "z-nova" });
    expect(b.gravados("conversation_messages")[0]).toMatchObject({ content: modelo.texto, status: "sent" });
  });
  it("a que já tem conversa no Zernio não troca", async () => {
    aceita("m1", { conversationId: "outra" });
    const b = banco();
    await enviarModeloNaConversa(b.admin, conversa, modelo);
    expect(b.gravados("conversations", "update")[0]).not.toHaveProperty("provider_conversation_id");
  });
});

describe("reenviarNaConversa", () => {
  const falhou = (mais = {}): Responder => (p) => (p.tabela === "conversation_messages" && p.acao === "update" ? { id: "msg-9", content: TEXTO, scheduled_message_id: null, ...mais } : null);

  it("usa a mesma mensagem, só se ela ainda é uma falha", async () => {
    aceita("m2");
    const b = banco(falhou());
    expect(await reenviarNaConversa(b.admin, conversa, "msg-9")).toMatchObject({ ok: true, mensagemId: "msg-9" });
    expect(b.gravados("conversation_messages", "insert")).toEqual([]);
    const [reserva, gravou] = b.pedidos.filter((p) => p.tabela === "conversation_messages");
    expect(reserva.filtros).toEqual(expect.arrayContaining([["eq", "status", "failed"], ["eq", "direction", "outbound"], ["eq", "conversation_id", "conv-1"]]));
    expect(gravou.dados).toEqual({ status: "sent", provider_message_id: "m2", erro_do_envio: null });
  });
  it("outra pessoa já reenviou: null, e nada sai", async () => {
    expect(await reenviarNaConversa(banco().admin, conversa, "msg-9")).toBeNull();
    expect(corpos).toEqual([]);
  });
  it("falhou de novo: fica o motivo novo", async () => {
    recusa({}, 401);
    const b = banco(falhou());
    expect((await reenviarNaConversa(b.admin, conversa, "msg-9"))?.ok).toBe(false);
    expect(b.gravados("conversation_messages", "update")[1]).toEqual({ erro_do_envio: expect.stringContaining("não aceitou a chave") });
  });
  it("a agendada que tinha falhado passa a enviada", async () => {
    aceita("m3");
    const b = banco(falhou({ scheduled_message_id: "ag-1" }));
    await reenviarNaConversa(b.admin, conversa, "msg-9");
    expect(b.gravados("scheduled_messages", "update")).toEqual([expect.objectContaining({ status: "sent", error_msg: null })]);
  });
});
