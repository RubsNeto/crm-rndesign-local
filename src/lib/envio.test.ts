// O envio pelos três provedores (_shared/envio.ts). Nenhuma chamada sai para a rede.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContaCanal } from "../../supabase/functions/_shared/canal";
import {
  enviarAudioPelaConta, enviarPelaConta, mandarPelaEvolution, mandarPelaMeta, mandarPeloZernio,
} from "../../supabase/functions/_shared/envio";

// O jsdom não tem AbortSignal.timeout; o Deno e o Node têm.
AbortSignal.timeout ??= () => new AbortController().signal;

const EVOLUTION = { server_url: "https://evo.exemplo", api_key: "chave", instance_name: "vendas 1" };
const META = { phone_number_id: "111", access_token: "token", business_account_id: "222" };
const conta = (mais: Partial<ContaCanal>): ContaCanal => ({
  id: "conta-1", org_id: "org-1", provider: "evolution", channel: "whatsapp", label: "Vendas", role: "ambos", ai_enabled: true, ai_instruction: "",
  ai_funnel_mode: "inherit", notifications_default: false, is_active: true, evolution: null, meta: null, zernio: null, ...mais,
});
const evolution = conta({ evolution: EVOLUTION });
const meta = conta({ provider: "meta_official", meta: META });
const zernio = conta({ provider: "zernio", channel: "instagram", zernio: { api_key: "z", profile_id: "p", account_id: "acc-1" } });
const ANA = { phone_number: "5511987654321", channel: "whatsapp", provider_conversation_id: "conv/1" };

let respostas: (Response | Error)[] = [];
let pedidos: { url: string; init: RequestInit }[] = [];
const corpo = (i = 0) => JSON.parse(String(pedidos[i].init.body));
const responder = (corpo: unknown, status = 200, headers: Record<string, string> = {}) => respostas.push(new Response(JSON.stringify(corpo), { status, headers }));
const demorou = () => Object.assign(new Error("demorou"), { name: "TimeoutError" });

beforeEach(() => {
  respostas = [];
  pedidos = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    pedidos.push({ url, init });
    const r = respostas.shift() ?? new Error("chamada a mais");
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Evolution", () => {
  it("texto: instância no endereço, chave no cabeçalho, id da mensagem de volta", async () => {
    responder({ key: { id: "3EB0" } }, 201);
    expect(await enviarPelaConta(evolution, ANA, "Oi")).toEqual({ ok: true, providerMessageId: "3EB0" });
    expect(pedidos[0].url).toBe("https://evo.exemplo/message/sendText/vendas%201");
    expect(pedidos[0].init.headers).toMatchObject({ apikey: "chave" });
    expect(corpo()).toEqual({ number: ANA.phone_number, text: "Oi" });
  });
  it("arquivo com legenda", async () => {
    responder({ key: { id: "3EB1" } });
    await enviarPelaConta(evolution, ANA, "Segue", { tipo: "document", link: "https://a/x.pdf", nome: "Proposta.pdf" });
    expect(pedidos[0].url).toContain("/message/sendMedia/");
    expect(corpo()).toEqual({ number: ANA.phone_number, mediatype: "document", media: "https://a/x.pdf", caption: "Segue", fileName: "Proposta.pdf" });
  });
  it("áudio vai para a rota de voz, em base64", async () => {
    responder({ key: { id: "3EB2" } });
    await enviarAudioPelaConta(evolution, ANA, { bytes: new Uint8Array([1, 2, 3]), link: async () => { throw new Error("não precisa"); } });
    expect(pedidos[0].url).toContain("/message/sendWhatsAppAudio/");
    expect(corpo()).toEqual({ number: ANA.phone_number, audio: "AQID", encoding: true });
  });
});

describe("Meta", () => {
  it("texto", async () => {
    responder({ messages: [{ id: "wamid.1" }] });
    expect(await enviarPelaConta(meta, ANA, "Oi")).toEqual({ ok: true, providerMessageId: "wamid.1" });
    expect(pedidos[0].url).toMatch(/\/111\/messages$/);
    expect(corpo()).toEqual({ messaging_product: "whatsapp", to: ANA.phone_number, type: "text", text: { body: "Oi" } });
  });
  it("quem não mostra o telefone recebe pelo identificador", async () => {
    responder({ messages: [{ id: "wamid.2" }] });
    await enviarPelaConta(meta, { phone_number: "BR.13491208655302741918" }, "Oi");
    expect(corpo()).toMatchObject({ recipient: "BR.13491208655302741918" });
    expect(corpo()).not.toHaveProperty("to");
  });
  it("só o documento leva o nome do arquivo (na foto, a Meta recusa)", async () => {
    responder({ messages: [{ id: "a" }] });
    responder({ messages: [{ id: "b" }] });
    await enviarPelaConta(meta, ANA, "", { tipo: "document", link: "https://a/x.pdf", nome: "x.pdf" });
    await enviarPelaConta(meta, ANA, "Veja", { tipo: "image", link: "https://a/x.jpg", nome: "x.jpg" });
    expect(corpo(0).document).toEqual({ link: "https://a/x.pdf", filename: "x.pdf" });
    expect(corpo(1).image).toEqual({ link: "https://a/x.jpg", caption: "Veja" });
  });
  it("áudio: sobe o arquivo e depois manda a mensagem que aponta para ele", async () => {
    responder({ id: "midia-1" });
    responder({ messages: [{ id: "wamid.3" }] });
    const r = await enviarAudioPelaConta(meta, ANA, { bytes: new Uint8Array([1]), link: async () => null });
    expect(r.providerMessageId).toBe("wamid.3");
    expect(pedidos[0].url).toMatch(/\/111\/media$/);
    expect((pedidos[0].init.body as FormData).get("type")).toBe("audio/mpeg");
    expect(corpo(1)).toMatchObject({ type: "audio", audio: { id: "midia-1" } });
  });
});

describe("Zernio", () => {
  it("responde dentro da conversa dele, com a conta e uma chave que não repete", async () => {
    responder({ success: true, data: { messageId: "m1", conversationId: "conv/1" } });
    expect(await enviarPelaConta(zernio, ANA, "Oi")).toMatchObject({ ok: true, providerMessageId: "m1" });
    expect(pedidos[0].url).toMatch(/\/inbox\/conversations\/conv%2F1\/messages$/);
    expect(corpo()).toEqual({ accountId: "acc-1", message: "Oi" });
    expect((pedidos[0].init.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("documento é `file`, e o áudio vai como anexo, sem texto e sem `voiceNote`", async () => {
    responder({ data: { messageId: "m2" } });
    responder({ data: { messageId: "m3" } });
    await enviarPelaConta(zernio, ANA, "Segue", { tipo: "document", link: "https://a/x.pdf", nome: "x.pdf" });
    await enviarAudioPelaConta(zernio, ANA, { bytes: new Uint8Array([1]), link: async () => "https://a/voz.mp3" });
    expect(corpo(0)).toEqual({ accountId: "acc-1", message: "Segue", attachmentUrl: "https://a/x.pdf", attachmentType: "file", attachmentName: "x.pdf" });
    expect(corpo(1)).toEqual({ accountId: "acc-1", attachmentUrl: "https://a/voz.mp3", attachmentType: "audio" });
  });
  it("conversa que ainda não existe no Zernio não tem para onde responder, e diz isso", async () => {
    const r = await enviarPelaConta(zernio, { ...ANA, channel: "instagram", provider_conversation_id: null }, "Oi");
    expect(r).toMatchObject({ ok: false, motivo: "Pelo Zernio, só dá para responder depois que o cliente escreve. Espere a mensagem dele no Instagram." });
    expect(pedidos).toHaveLength(0);
  });
  it("conta herdada do histórico: descobre a conta conectada antes", async () => {
    responder({ accounts: [{ _id: "velha" }, { _id: "acc-9", isActive: true }] });
    responder({ data: { messageId: "m4" } });
    await enviarPelaConta({ ...zernio, zernio: { ...zernio.zernio!, account_id: null } }, ANA, "Oi");
    expect(corpo(1).accountId).toBe("acc-9");
  });
  it("abertura devolve a conversa que nasceu", async () => {
    responder({ data: { messageId: "m5", conversationId: "nova" } }, 201);
    expect(await mandarPeloZernio("z", "whatsapp", "", {})).toMatchObject({ ok: true, providerMessageId: "m5", providerConversationId: "nova" });
  });
  it("perto do limite por minuto pede calma, mesmo tendo enviado", async () => {
    responder({ data: { messageId: "a" } }, 200, { "x-ratelimit-remaining": "9" });
    responder({ data: { messageId: "b" } }, 200, { "x-ratelimit-remaining": "10" });
    expect((await mandarPeloZernio("z", "whatsapp", "", {})).espere).toBe(true);
    expect((await mandarPeloZernio("z", "whatsapp", "", {})).espere).toBe(false);
  });
});

describe("quando não sai", () => {
  it("o provedor demorou: pode ter saído, e repetir pode duplicar", async () => {
    respostas.push(demorou());
    expect(await enviarPelaConta(evolution, ANA, "Oi")).toMatchObject({ ok: false, incerto: true, motivo: expect.stringContaining("não confirmou o envio") });
  });
  it("não deu para conectar: não saiu", async () => {
    respostas.push(new Error("rede fora"));
    expect(await enviarPelaConta(meta, ANA, "Oi")).toMatchObject({ ok: false, incerto: false, motivo: "Não foi possível falar com a Meta. Espere um pouco e tente de novo." });
  });
  it("resposta que não é JSON não derruba a function", async () => {
    respostas.push(new Response("<html>502</html>", { status: 502 }));
    expect(await enviarPelaConta(evolution, ANA, "Oi")).toMatchObject({ ok: false, motivo: "O servidor Evolution deu erro ao enviar (502). Espere um pouco e tente de novo." });
  });
  it("conta sem credencial: canal desligado", async () => {
    expect((await enviarPelaConta(conta({}), ANA, "Oi")).motivo).toBe("O canal desta conversa está desligado ou foi removido. Veja em Configurações > Canais.");
  });
  it.each([
    [130429, 429, { espere: true, daPessoa: false }],
    [80007, 400, { espere: true, daPessoa: false }],
    [131026, 400, { espere: false, daPessoa: true }],
    [190, 401, { espere: false, daPessoa: false }],
  ])("Meta %d: quem espera e quem é só desta pessoa", async (code, status, esperado) => {
    responder({ error: { code, message: "x" } }, status);
    expect(await mandarPelaMeta(META, ANA.phone_number, {})).toMatchObject({ ok: false, codigo: code, incerto: false, ...esperado });
  });
  it("erro 5xx da Meta e do Zernio é incerto; o da Evolution, não", async () => {
    responder({ error: { code: 1 } }, 500);
    responder({ error: "x" }, 502);
    responder({}, 500);
    expect((await mandarPelaMeta(META, "1", {})).incerto).toBe(true);
    expect((await mandarPeloZernio("z", "whatsapp", "", {})).incerto).toBe(true);
    expect((await mandarPelaEvolution(EVOLUTION, "sendText", {})).incerto).toBeUndefined();
  });
  it("o log não leva a mensagem do cliente", async () => {
    responder({ error: "x" }, 400);
    await enviarPelaConta(zernio, ANA, "segredo do cliente");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("segredo");
  });
});
