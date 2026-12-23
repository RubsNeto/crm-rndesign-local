// O formato da Evolution, o WhatsApp por QR Code (_shared/mensagemEvolution.ts).
import { describe, expect, it } from "vitest";
import { enderecoDaMensagem, lerMensagemEvolution, origemDaEnviada } from "../../supabase/functions/_shared/mensagemEvolution";

const texto = (m: unknown) => lerMensagemEvolution(m)?.texto;
const previa = (m: unknown) => lerMensagemEvolution(m)?.previa;

describe("lerMensagemEvolution", () => {
  it("texto simples, com link e resposta de botão ou lista", () => {
    expect(texto({ conversation: "Oi" })).toBe("Oi");
    expect(texto({ extendedTextMessage: { text: "Veja https://a.com" } })).toBe("Veja https://a.com");
    expect(texto({ buttonsResponseMessage: { selectedDisplayText: "Quero" } })).toBe("Quero");
    expect(texto({ listResponseMessage: { title: "Plano anual" } })).toBe("Plano anual");
  });

  it("mensagem temporária, de visualização única e documento com legenda vêm dentro de um envelope", () => {
    expect(texto({ ephemeralMessage: { message: { viewOnceMessageV2: { message: { conversation: "Oi" } } } } })).toBe("Oi");
    const doc = lerMensagemEvolution({ documentWithCaptionMessage: { message: { documentMessage: { fileName: "Orçamento.pdf", caption: "Segue", mimetype: "application/pdf" } } } });
    expect(doc).toEqual({
      tipo: "document", texto: "Segue", previa: "📎 Segue",
      arquivo: { tipo: "document", pasta: "documento", ext: "bin", nome: "Orçamento.pdf", mimetype: "application/pdf" },
    });
  });

  it.each([
    [{ imageMessage: { caption: "minha conta" } }, "image", "📷 minha conta"],
    [{ videoMessage: {} }, "video", "🎥 Vídeo"],
    [{ ptvMessage: {} }, "video", "🎥 Vídeo"],
    [{ stickerMessage: {} }, "image", "🈁 Figurinha"],
    [{ audioMessage: { mimetype: "audio/ogg; codecs=opus" } }, "audio", "🎤 Áudio"],
  ])("%j", (mensagem, tipo, previaEsperada) => {
    expect(lerMensagemEvolution(mensagem)).toMatchObject({ tipo, previa: previaEsperada });
  });

  // Estas quatro se perdiam: o cliente mandava e a conversa parecia muda.
  it("localização, contato e pedido do catálogo viram texto", () => {
    expect(texto({ locationMessage: { name: "Loja", address: "Rua A, 1", degreesLatitude: -23.5, degreesLongitude: -46.6 } }))
      .toBe("📍 Loja, Rua A, 1 (-23.5, -46.6) https://maps.google.com/?q=-23.5,-46.6");
    expect(previa({ liveLocationMessage: { degreesLatitude: 1, degreesLongitude: 2 } })).toBe("📍 Localização");
    expect(texto({ contactMessage: { displayName: "Bia", vcard: "BEGIN:VCARD\nTEL;type=CELL;waid=5511:+55 11 98765-4321\nEND:VCARD" } })).toBe("👤 Contato: Bia · +55 11 98765-4321");
    expect(texto({ contactsArrayMessage: { contacts: [{ displayName: "Bia" }, { displayName: "Caio" }] } })).toBe("👤 Contato: Bia; Caio");
    expect(texto({ orderMessage: { itemCount: 2, message: "Pode ser hoje?" } })).toBe("🛒 Pedido pelo catálogo, 2 itens: Pode ser hoje?");
  });

  it.each([[{ reactionMessage: { text: "👍" } }], [{ protocolMessage: { type: 0 } }], [{ pollUpdateMessage: {} }], [{ conversation: "   " }], [null]])(
    "%j não é mensagem de conversa", (mensagem) => expect(lerMensagemEvolution(mensagem)).toBeNull());
});

describe("enderecoDaMensagem", () => {
  const de = (jid: string, mais = {}) => enderecoDaMensagem({ remoteJid: jid, ...mais });

  it("o telefone, mesmo de outro aparelho", () => {
    expect(de("5511987654321@s.whatsapp.net").telefone).toBe("5511987654321");
    expect(de("5511987654321:12@s.whatsapp.net").telefone).toBe("5511987654321");
  });
  it("identificador interno (@lid): o telefone vem num campo ao lado", () => {
    expect(de("123456789@lid", { remoteJidAlt: "5511987654321@s.whatsapp.net" })).toEqual({ telefone: "5511987654321", semTelefone: false });
    expect(de("123456789@lid", { senderPn: "5511987654321@s.whatsapp.net" }).telefone).toBe("5511987654321");
    expect(enderecoDaMensagem({ remoteJid: "123456789@lid" }, { senderPn: "5511987654321@s.whatsapp.net" }).telefone).toBe("5511987654321");
  });
  it("na enviada, senderPn é o nosso número: não serve", () => {
    expect(de("123456789@lid", { fromMe: true, senderPn: "5511900000000@s.whatsapp.net" })).toEqual({ telefone: null, semTelefone: true });
  });
  it("grupo, status e canal ficam de fora, sem avisar que falta o telefone", () => {
    for (const jid of ["120363041234567890@g.us", "status@broadcast", "123456789012@newsletter", ""]) {
      expect(de(jid, { senderPn: "5511987654321@s.whatsapp.net" }), jid).toEqual({ telefone: null, semTelefone: false });
    }
  });
});

describe("origemDaEnviada", () => {
  it.each([
    ["3A1B2C3D4E5F60718293", undefined, "celular"], // iPhone
    ["3EB0C767D097B7C7C5AE", undefined, "fora"], // WhatsApp Web e a própria Evolution
    ["AC1234567890ABCDEF1234567890ABCD", undefined, "celular"], // Android
    ["BAE5F1C2D3E4F506", undefined, "fora"],
    ["3EB0C767D097B7C7C5AE", "android", "celular"],
  ])("%s (%s) é %s", (id, aparelho, origem) => {
    expect(origemDaEnviada(id, aparelho)).toBe(origem);
  });
});
