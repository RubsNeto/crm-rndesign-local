import { describe, expect, it } from "vitest";
import { conversationName, telefoneDaConversa } from "./nomeDaConversa";
import { telefoneNaTela } from "./telefone";

describe("o telefone como a equipe lê", () => {
  it.each([
    ["5511987654321", "(11) 98765-4321"],
    ["+55 (11) 98765-4321", "(11) 98765-4321"],
    // O WhatsApp ainda guarda contas antigas sem o nono dígito, e o fixo não tem.
    ["551187654321", "(11) 8765-4321"],
    ["11987654321", "(11) 98765-4321"],
    // De fora do Brasil: com o país.
    ["351912345678", "+351912345678"],
    ["14155550123", "+14155550123"],
    // Não é telefone: fica como veio.
    ["12345", "12345"],
  ])("%s vira %s", (telefone, esperado) => {
    expect(telefoneNaTela(telefone)).toBe(esperado);
  });

  it.each(["(11) 98765-4321 ramal 5", "11 98765-4321 / 11 3333-4444"])("o que não é um número só fica como foi escrito: %s", (escrito) => {
    expect(telefoneNaTela(escrito)).toBe(escrito);
  });
});

describe("o nome da conversa", () => {
  const conversa = (extra: Partial<Parameters<typeof conversationName>[0]> = {}) => ({
    channel: "whatsapp", phone_number: "5511987654321", channel_contact_name: null, contact: null, ...extra,
  });

  it("o contato do CRM, o nome do canal, o telefone, e só então o canal", () => {
    const contact = { first_name: "Ana", last_name: "Souza" };
    expect(conversationName(conversa({ contact, channel_contact_name: "Aninha" }))).toBe("Ana Souza");
    expect(conversationName(conversa({ channel_contact_name: " Aninha " }))).toBe("Aninha");
    expect(conversationName(conversa())).toBe("(11) 98765-4321");
    expect(conversationName(conversa({ phone_number: "" }))).toBe("Contato do WhatsApp");
  });

  it("quem não mostra o telefone, e os canais sem telefone, não aparecem como um código", () => {
    const semNumero = conversa({ phone_number: "BR.13491208655302741918" });
    expect(telefoneDaConversa(semNumero)).toBeNull();
    expect(conversationName(semNumero)).toBe("Contato do WhatsApp");
    const insta = conversa({ channel: "instagram", phone_number: "17841400008460056" });
    expect(telefoneDaConversa(insta)).toBeNull();
    expect(conversationName(insta)).toBe("Contato do Instagram");
  });
});
