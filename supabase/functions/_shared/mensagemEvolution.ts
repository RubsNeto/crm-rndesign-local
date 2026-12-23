// Lê uma mensagem no formato da Evolution (o do WhatsApp por QR Code), recebida
// ou enviada pelo próprio número.
import {
  type Formato, type MensagemLida, mensagemComArquivo, mensagemDeContatos, mensagemDeLocal, mensagemDePedido,
  mensagemDeTexto, no, type No,
} from "./mensagemDaConversa.ts";

// Mensagem temporária, de visualização única e documento com legenda chegam
// dentro de um envelope.
const ENVELOPES = [
  "ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension",
  "documentWithCaptionMessage", "editedMessage",
];
const ENVELOPES_SEGUIDOS = 5;

export function abrirEnvelope(recebida: No): No {
  let mensagem = recebida;
  for (let i = 0; i < ENVELOPES_SEGUIDOS; i++) {
    const dentro = ENVELOPES.map((e) => no(no(mensagem[e])?.message)).find(Boolean);
    if (!dentro) break;
    mensagem = dentro;
  }
  return mensagem;
}

const ARQUIVOS: [string, Formato][] = [
  ["imageMessage", "image"], ["videoMessage", "video"], ["ptvMessage", "video"],
  ["documentMessage", "document"], ["stickerMessage", "sticker"], ["audioMessage", "audio"],
];

const telefoneDoCartao = (vcard: unknown) => String(vcard ?? "").match(/TEL[^:\n]*:([+\d][\d ()-]+)/i)?.[1].trim() ?? null;
const cartao = (c: No) => ({ nome: String(c.displayName ?? "") || null, telefone: telefoneDoCartao(c.vcard) });

/**
 * null para o que não é mensagem de conversa: reação, enquete, mensagem apagada
 * ou editada e avisos internos do WhatsApp.
 */
export function lerMensagemEvolution(recebida: unknown): MensagemLida | null {
  const m = abrirEnvelope(no(recebida) ?? {});

  for (const [chave, formato] of ARQUIVOS) {
    const arquivo = no(m[chave]);
    if (arquivo) {
      return mensagemComArquivo(formato, { legenda: arquivo.caption, nome: arquivo.fileName ?? arquivo.title, mimetype: arquivo.mimetype });
    }
  }

  const texto = m.conversation
    ?? no(m.extendedTextMessage)?.text
    // Toque num botão ou numa opção de lista.
    ?? no(m.buttonsResponseMessage)?.selectedDisplayText
    ?? no(m.templateButtonReplyMessage)?.selectedDisplayText
    ?? no(m.listResponseMessage)?.title
    ?? no(no(m.interactiveResponseMessage)?.body)?.text;
  if (texto) return mensagemDeTexto(texto);

  const local = no(m.locationMessage) ?? no(m.liveLocationMessage);
  if (local) {
    return mensagemDeLocal({
      nome: String(local.name ?? "") || null, endereco: String(local.address ?? "") || null,
      latitude: local.degreesLatitude, longitude: local.degreesLongitude,
    });
  }

  const contato = no(m.contactMessage);
  if (contato) return mensagemDeContatos([cartao(contato)]);
  const contatos = no(m.contactsArrayMessage)?.contacts;
  if (Array.isArray(contatos)) return mensagemDeContatos(contatos.map((c) => cartao(no(c) ?? {})));

  const pedido = no(m.orderMessage);
  if (pedido) return mensagemDePedido(Number(pedido.itemCount) || 0, pedido.message);
  return null;
}

export interface Endereco {
  /** Telefone do outro lado, só dígitos. null quando não é conversa individual ou veio sem telefone. */
  telefone: string | null;
  /** Conversa individual que veio só com o identificador interno do WhatsApp (@lid). */
  semTelefone: boolean;
}

/** "5511999998888:12@s.whatsapp.net" é o mesmo número em outro aparelho; "_1" é um agente. */
function telefoneDoJid(jid: unknown): string | null {
  const numero = String(jid ?? "").match(/^(\d{8,20})(?:_\d+)?(?::\d+)?@(?:s\.whatsapp\.net|c\.us)$/)?.[1];
  return numero ?? null;
}

/**
 * Quem está do outro lado. O WhatsApp vem trocando o telefone por um
 * identificador interno (@lid), e o telefone passa a vir num campo ao lado.
 * Grupo, status e canal não são conversa do CRM.
 */
export function enderecoDaMensagem(chave: unknown, dados: unknown = {}): Endereco {
  const k = no(chave) ?? {};
  const d = no(dados) ?? {};
  const candidatos = [k.remoteJid, k.remoteJidAlt];
  // senderPn é o telefone de quem mandou: na enviada, seria o nosso número.
  if (!k.fromMe) candidatos.push(k.senderPn, d.senderPn);
  const eLid = String(k.remoteJid ?? "").endsWith("@lid");
  const telefone = telefoneDoJid(k.remoteJid) ?? (eLid ? candidatos.map(telefoneDoJid).find(Boolean) ?? null : null);
  return { telefone, semTelefone: eLid && !telefone };
}

/**
 * De que aparelho a mensagem saiu, pelo formato do id que cada aplicativo do
 * WhatsApp usa. O que não for claramente um celular pode ter saído pelo CRM: o
 * WhatsApp Web e a Evolution usam ids parecidos.
 */
export function origemDaEnviada(id: string, aparelho?: unknown): "celular" | "fora" {
  if (aparelho === "ios" || aparelho === "android") return "celular";
  if (/^3E/.test(id)) return "fora";
  return /^3A.{18}$/.test(id) || /^(.{21}|.{32})$/.test(id) ? "celular" : "fora";
}
