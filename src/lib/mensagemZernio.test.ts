// O formato do Zernio, em todos os canais (_shared/mensagemZernio.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  destinatarioDaZernio, enviadaPelaZernio, idDoItem, lerMensagemZernio, pessoaDaZernio,
} from "../../supabase/functions/_shared/mensagemZernio";

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());
const resumo = (m: unknown, contexto?: unknown) => lerMensagemZernio(m, contexto).map(({ lida, url }) => [lida.tipo, lida.texto, url]);

describe("lerMensagemZernio", () => {
  it("texto", () => {
    expect(resumo({ text: "Oi" })).toEqual([["text", "Oi", null]]);
  });
  // No Instagram várias fotos vêm numa mensagem só, e as outras se perdiam.
  it("uma mensagem por arquivo, com o texto na primeira", () => {
    expect(resumo({ text: "Olha", attachments: [{ type: "image", url: "https://a/1" }, { type: "image", url: "https://a/2" }] }))
      .toEqual([["image", "Olha", "https://a/1"], ["image", "", "https://a/2"]]);
  });
  it.each([
    [{ type: "voice", url: "u" }, "audio"],
    [{ type: "file", url: "u", filename: "a.pdf" }, "document"],
    [{ type: "sticker", url: "u" }, "image"],
    [{ type: "gif", url: "u" }, "image"],
    [{ mimeType: "video/mp4", url: "u" }, "video"],
  ])("%j é %s", (anexo, tipo) => {
    expect(resumo({ attachments: [anexo] })[0][0]).toBe(tipo);
  });
  it("formato antigo, com o arquivo fora da lista", () => {
    expect(resumo({ media: { type: "image", mediaUrl: "u" } })).toEqual([["image", "", "u"]]);
    expect(resumo({ audio: { url: "u" } })).toEqual([["audio", "", "u"]]);
  });
  it("publicação compartilhada e menção no story viram texto com o link; o que a pessoa escreveu vem antes", () => {
    expect(resumo({ text: "Quanto custa?", attachments: [{ type: "share", url: "https://ig/p/1", payload: { title: "Tênis" } }] }))
      .toEqual([["text", "Quanto custa?", null], ["text", "🔗 Publicação compartilhada: Tênis https://ig/p/1", null]]);
    expect(resumo({ attachments: [{ type: "unsupported_type", originalType: "story_mention", url: "https://ig/s/1" }] })[0][1])
      .toBe("📣 Marcou a empresa nos stories: https://ig/s/1");
  });
  it("localização, contato, pedido e conteúdo não entregue vêm no contexto", () => {
    expect(resumo({}, { location: { latitude: 1, longitude: 2, name: "Loja" } })[0][1]).toContain("📍 Loja");
    expect(resumo({}, { contacts: [{ name: { formatted_name: "Bia" }, phones: [] }] })[0][1]).toBe("👤 Contato: Bia");
    expect(resumo({}, { order: { product_items: [{}, {}] } })[0][1]).toContain("2 itens");
    expect(resumo({ direction: "outgoing" }, { unsupported: {} })[0][1]).toContain("enviado pelo celular");
  });
  it("anexo que não dá para ler: fica o texto, e o log só leva o nome dos campos", () => {
    expect(resumo({ text: "Oi", attachments: [{ type: "novo_tipo", telefone: "5511" }] })).toEqual([["text", "Oi", null]]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("type, telefone"));
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("5511");
  });
  it("nada para mostrar", () => {
    expect(lerMensagemZernio({ text: " " })).toEqual([]);
    expect(lerMensagemZernio(null)).toEqual([]);
  });
});

it("cada arquivo tem o seu id, para a reentrega ser reconhecida", () => {
  expect([idDoItem("m1", 0), idDoItem("m1", 1), idDoItem(null, 1)]).toEqual(["m1", "m1#2", null]);
});

describe("quem é a pessoa", () => {
  it("no WhatsApp, o telefone; sem ele, o identificador da Meta", () => {
    expect(pessoaDaZernio({ id: "+5511987654321", phoneNumber: "+5511987654321", businessScopedUserId: "BR.1", name: "Ana" }))
      .toEqual({ endereco: "5511987654321", idNoCanal: "BR.1", nome: "Ana" });
    expect(pessoaDaZernio({ id: "BR.1", businessScopedUserId: "BR.1", whatsappUsername: "ana" })).toEqual({ endereco: "BR.1", idNoCanal: "BR.1", nome: "@ana" });
  });
  it("nas redes, o id de lá e o @", () => {
    expect(pessoaDaZernio({ id: "17841", username: "@ana" })).toEqual({ endereco: "17841", idNoCanal: "17841", nome: "@ana" });
  });
  it("na enviada, é o outro lado da conversa", () => {
    expect(destinatarioDaZernio({ participantId: "+5511987654321", businessScopedUserId: "BR.1" })).toEqual({ endereco: "5511987654321", idNoCanal: "BR.1" });
  });
});

describe("enviadaPelaZernio", () => {
  it.each([
    [{ sentVia: "api" }, null],
    [{ sentVia: "bulk-api" }, null],
    [{ source: "whatsapp_business_app" }, { origem: "celular", dePessoa: true }],
    [{ sentVia: "inbox" }, { origem: "fora", dePessoa: true }],
    [{ sentVia: "workflow" }, { origem: "fora", dePessoa: false }],
    [{ source: "meta_business_agent" }, { origem: "fora", dePessoa: false }],
  ])("%j", (mensagem, esperado) => {
    expect(enviadaPelaZernio(mensagem)).toEqual(esperado);
  });
});
