// O formato da API oficial do WhatsApp (_shared/mensagemMeta.ts).
import { describe, expect, it } from "vitest";
import { lerMensagemMeta, pessoaDaMeta } from "../../supabase/functions/_shared/mensagemMeta";

const lida = (m: unknown, lado?: "to") => lerMensagemMeta(m, lado)?.lida;

describe("lerMensagemMeta", () => {
  it("texto, botão e opção de lista", () => {
    expect(lida({ type: "text", text: { body: "Oi" } })?.texto).toBe("Oi");
    expect(lida({ type: "button", button: { text: "Quero" } })?.texto).toBe("Quero");
    expect(lida({ type: "interactive", interactive: { list_reply: { title: "Plano anual" } } })?.texto).toBe("Plano anual");
    expect(lida({ type: "interactive", interactive: { button_reply: { title: "Sim" } } })?.texto).toBe("Sim");
  });
  it("arquivo leva o id para baixar, a legenda e, no documento, o nome", () => {
    expect(lerMensagemMeta({ type: "document", document: { id: "m1", filename: "a.pdf", caption: "Segue", mime_type: "application/pdf" } })).toEqual({
      arquivoId: "m1",
      lida: { tipo: "document", texto: "Segue", previa: "📎 Segue", arquivo: { tipo: "document", pasta: "documento", ext: "bin", nome: "a.pdf", mimetype: "application/pdf" } },
    });
    expect(lerMensagemMeta({ type: "image", image: { id: "m2" } })).toMatchObject({ arquivoId: "m2", lida: { tipo: "image", texto: "" } });
  });
  it("localização, contato e pedido viram texto", () => {
    expect(lida({ type: "location", location: { latitude: -23.5, longitude: -46.6, name: "Loja" } })?.previa).toBe("📍 Loja");
    expect(lida({ type: "contacts", contacts: [{ name: { formatted_name: "Bia" }, phones: [{ wa_id: "5511987654321" }] }] })?.texto).toBe("👤 Contato: Bia · 5511987654321");
    expect(lida({ type: "order", order: { product_items: [{}], text: "" } })?.texto).toBe("🛒 Pedido pelo catálogo, 1 item");
  });
  it("o que o WhatsApp não entrega fica registrado, com quem mandou", () => {
    expect(lida({ type: "unsupported" })?.texto).toContain("O cliente enviou");
    expect(lida({ type: "unsupported" }, "to")?.texto).toContain("enviado pelo celular");
  });
  it.each([[{ type: "reaction", reaction: { emoji: "👍" } }], [{ type: "system", system: {} }], [{}], [null]])(
    "%j não é mensagem de conversa", (m) => expect(lerMensagemMeta(m)).toBeNull());
});

describe("pessoaDaMeta", () => {
  const contatos = [{ wa_id: "5511987654321", user_id: "BR.123", profile: { name: "Ana" } }, { wa_id: "552199", profile: { name: "Outra" } }];
  it("telefone, identificador e nome", () => {
    expect(pessoaDaMeta({ from: "5511987654321", from_user_id: "BR.123" }, contatos)).toEqual({ endereco: "5511987654321", idNoCanal: "BR.123", nome: "Ana" });
  });
  // Quem usa nome de usuário no WhatsApp tinha a mensagem descartada.
  it("quem não mostra o telefone é reconhecido pelo identificador", () => {
    expect(pessoaDaMeta({ from_user_id: "BR.123" }, [{ user_id: "BR.123", profile: { username: "ana.souza" } }]))
      .toEqual({ endereco: "BR.123", idNoCanal: "BR.123", nome: "@ana.souza" });
  });
  it("na enviada pelo aplicativo, a pessoa é quem recebeu", () => {
    expect(pessoaDaMeta({ from: "5511900000000", to: "5511987654321" }, contatos, "to").nome).toBe("Ana");
  });
  it("sem ninguém", () => {
    expect(pessoaDaMeta({}, undefined)).toEqual({ endereco: null, idNoCanal: null, nome: null });
  });
});
