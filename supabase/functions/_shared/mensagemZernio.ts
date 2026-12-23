// Lê uma mensagem no formato da Zernio, recebida ou enviada pela própria empresa,
// em qualquer canal. docs.zernio.com/webhooks
import {
  type Formato, listaDe, type MensagemLida, mensagemComArquivo, mensagemDeTexto, no, type No,
} from "./mensagemDaConversa.ts";
import { contatosDaMeta, conteudoNaoEntregue, localDaMeta, pedidoDaMeta } from "./mensagemMeta.ts";

const texto = (valor: unknown) => (typeof valor === "string" && valor ? valor : null);

function formatoDoAnexo(tipo: string, mimetype: string): Formato | null {
  if (tipo.includes("audio") || tipo === "voice" || tipo === "ptt" || mimetype.startsWith("audio/")) return "audio";
  if (tipo === "sticker") return "sticker";
  if (tipo === "image" || tipo === "gif" || mimetype.startsWith("image/")) return "image";
  if (tipo === "video" || mimetype.startsWith("video/")) return "video";
  if (tipo === "file" || tipo === "document" || mimetype) return "document";
  return null;
}

export interface MensagemZernio {
  lida: MensagemLida;
  /** De onde baixar o arquivo. null quando o canal não deixa baixar. */
  url: string | null;
}

/** O contrato é attachments[] com { type, url }. `media` e `audio` são de versões antigas. */
function anexosDe(m: No): No[] {
  const soltos = [no(m.media), no(m.audio) && { type: "audio", ...no(m.audio) }];
  return [...listaDe(m.attachments), ...soltos.filter((a) => a !== null)];
}

/** Publicação, reel ou story que a pessoa mandou para a empresa, ou story em que marcou a empresa. */
function publicacao(anexo: No, extra: No, url: string): MensagemLida | null {
  const rotulo = anexo.originalType === "story_mention" ? "📣 Marcou a empresa nos stories" : "🔗 Publicação compartilhada";
  return mensagemDeTexto(`${rotulo}: ${[texto(extra.title), url].filter(Boolean).join(" ")}`, rotulo);
}

/** Localização, cartão de contato, pedido e conteúdo que o canal não entrega vêm fora da mensagem. */
function doContexto(contexto: No, daEmpresa: boolean): MensagemLida | null {
  const local = no(contexto.location);
  const pedido = no(contexto.order);
  if (local) return localDaMeta(local);
  if (pedido) return pedidoDaMeta(pedido);
  if (listaDe(contexto.contacts).length > 0) return contatosDaMeta(contexto.contacts);
  return no(contexto.unsupported) ? conteudoNaoEntregue(daEmpresa) : null;
}

/**
 * Um item por arquivo: no Instagram e no Messenger várias fotos vêm numa mensagem
 * só, e o CRM guarda um arquivo por mensagem. O texto fica no primeiro. Lista
 * vazia para o que não é mensagem de conversa.
 */
export function lerMensagemZernio(mensagem: unknown, contexto?: unknown): MensagemZernio[] {
  const m = no(mensagem) ?? {};
  const especial = doContexto(no(contexto) ?? {}, m.direction === "outgoing");
  if (especial) return [{ lida: especial, url: null }];

  const lidas: MensagemZernio[] = [];
  const naoLidos: string[] = [];
  for (const anexo of anexosDe(m)) {
    const extra = no(anexo.payload) ?? {};
    const url = texto(anexo.url) ?? texto(anexo.mediaUrl) ?? texto(anexo.downloadUrl) ?? texto(anexo.link);
    const mimetype = String(anexo.mimeType ?? anexo.mimetype ?? anexo.contentType ?? extra.mimeType ?? extra.mime_type ?? "");
    const tipo = String(anexo.type ?? anexo.mediaType ?? "").toLowerCase();
    const formato = formatoDoAnexo(tipo, mimetype);
    if (formato) {
      const nome = anexo.filename ?? anexo.fileName ?? extra.filename ?? extra.fileName;
      lidas.push({ lida: mensagemComArquivo(formato, { legenda: lidas.length ? "" : m.text, nome, mimetype }), url });
      continue;
    }
    const compartilhada = url && (tipo === "share" || tipo === "unsupported_type") ? publicacao(anexo, extra, url) : null;
    if (compartilhada) lidas.push({ lida: compartilhada, url: null });
    else naoLidos.push(Object.keys(anexo).join(", ") || "nenhuma");
  }
  // Só as chaves: o corpo traz nome e telefone do cliente, e isso não vai para o log.
  if (naoLidos.length) console.error(`[zernio] anexo em formato não reconhecido (chaves: ${naoLidos.join(" | ")})`);

  // O arquivo leva o texto como legenda; a publicação compartilhada e o anexo que
  // não deu para ler não levam.
  const escrita = mensagemDeTexto(m.text);
  if (escrita && !lidas[0]?.lida.arquivo) lidas.unshift({ lida: escrita, url: null });
  return lidas;
}

/** Id de cada item: o primeiro é o da mensagem, e os outros ganham um número. */
export const idDoItem = (id: string | null, posicao: number) => (id && posicao > 0 ? `${id}#${posicao + 1}` : id);

const semMais = (valor: unknown) => texto(valor)?.replace(/^\+/, "") || null;

export interface PessoaDaZernio {
  endereco: string | null;
  idNoCanal: string | null;
  nome: string | null;
}

/** Quem mandou. No WhatsApp vem o telefone ou, para quem não o mostra, o identificador da Meta. */
export function pessoaDaZernio(remetente: unknown): PessoaDaZernio {
  const s = no(remetente) ?? {};
  const id = semMais(s.id);
  const usuario = texto(s.username) ?? texto(s.whatsappUsername);
  return {
    endereco: semMais(s.phoneNumber) ?? id,
    idNoCanal: texto(s.businessScopedUserId) ?? id,
    nome: texto(s.name) ?? (usuario && `@${usuario.replace(/^@/, "")}`),
  };
}

/** Quem recebeu uma mensagem enviada: nela, o remetente é a própria empresa. */
export function destinatarioDaZernio(conversa: unknown): { endereco: string | null; idNoCanal: string | null } {
  const c = no(conversa) ?? {};
  const id = semMais(c.participantId);
  return { endereco: id, idNoCanal: texto(c.businessScopedUserId) ?? id };
}

/** Envios que a Zernio dispara sozinha: entram na conversa, mas não são alguém da equipe. */
const AUTOMATICOS = new Set(["broadcast", "sequence", "workflow", "comment_automation"]);

/**
 * De onde saiu uma mensagem enviada. null quando foi pela API: aí é o próprio CRM.
 * Só o aplicativo do WhatsApp Business é certeza de celular.
 */
export function enviadaPelaZernio(mensagem: unknown): { origem: "celular" | "fora"; dePessoa: boolean } | null {
  const m = no(mensagem) ?? {};
  const por = String(m.sentVia ?? "");
  if (por === "api" || por === "bulk-api") return null;
  return {
    origem: m.source === "whatsapp_business_app" ? "celular" : "fora",
    dePessoa: !AUTOMATICOS.has(por) && m.source !== "meta_business_agent",
  };
}
