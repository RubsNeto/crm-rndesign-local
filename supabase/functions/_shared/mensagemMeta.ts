// Lê o que a API oficial do WhatsApp (Meta) manda: a mensagem do cliente e a que a
// equipe enviou pelo aplicativo no mesmo número.
// developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference
import {
  type Formato, listaDe, type MensagemLida, mensagemComArquivo, mensagemDeContatos, mensagemDeLocal, mensagemDePedido,
  mensagemDeTexto, no, type No,
} from "./mensagemDaConversa.ts";

const ARQUIVOS: Record<string, Formato> = {
  image: "image", video: "video", document: "document", sticker: "sticker", audio: "audio",
};

const texto = (valor: unknown) => (typeof valor === "string" && valor ? valor : null);

export interface MensagemMeta {
  lida: MensagemLida;
  /** Id do arquivo na Meta, para baixar. */
  arquivoId: string | null;
}

const semArquivo = (lida: MensagemLida | null): MensagemMeta | null => lida && { lida, arquivoId: null };

export const localDaMeta = (c: No) =>
  mensagemDeLocal({ nome: texto(c.name), endereco: texto(c.address), latitude: c.latitude, longitude: c.longitude });

export const contatosDaMeta = (cartoes: unknown) =>
  mensagemDeContatos(listaDe(cartoes).map((p) => {
    const [telefone] = listaDe(p.phones);
    return { nome: texto(no(p.name)?.formatted_name), telefone: texto(telefone?.phone) ?? texto(telefone?.wa_id) };
  }));

export const pedidoDaMeta = (c: No) => mensagemDePedido(listaDe(c.product_items).length, c.text);

/** Chegou algo que o WhatsApp não entrega aqui. Fica o registro, para a conversa não parecer muda. */
export const conteudoNaoEntregue = (daEmpresa: boolean) =>
  mensagemDeTexto(
    daEmpresa
      ? "⚠️ Conteúdo enviado pelo celular que o WhatsApp Business não mostra por aqui (ex.: enquete ou álbum de fotos)."
      : "⚠️ O cliente enviou um conteúdo que o WhatsApp Business não entrega por aqui (ex.: enquete ou figurinha animada). Peça para mandar como texto ou foto.",
    "⚠️ Conteúdo não suportado",
  );

/**
 * `lado` é onde está o cliente: "from" na mensagem dele, "to" na que a equipe enviou.
 * null para o que não é mensagem de conversa: reação, mensagem apagada ou editada,
 * aviso do sistema.
 */
export function lerMensagemMeta(recebida: unknown, lado: "from" | "to" = "from"): MensagemMeta | null {
  const m = no(recebida) ?? {};
  const tipo = String(m.type ?? "");
  const c = no(m[tipo]) ?? {};

  if (ARQUIVOS[tipo]) {
    return {
      lida: mensagemComArquivo(ARQUIVOS[tipo], { legenda: c.caption, nome: c.filename, mimetype: c.mime_type }),
      arquivoId: texto(c.id),
    };
  }
  switch (tipo) {
    case "text": return semArquivo(mensagemDeTexto(c.body));
    case "button": return semArquivo(mensagemDeTexto(c.text));
    case "interactive": return semArquivo(mensagemDeTexto(no(c.list_reply)?.title ?? no(c.button_reply)?.title));
    case "location": return semArquivo(localDaMeta(c));
    case "contacts": return semArquivo(contatosDaMeta(m.contacts));
    case "order": return semArquivo(pedidoDaMeta(c));
    case "unsupported": return semArquivo(conteudoNaoEntregue(lado === "to"));
    default: return null;
  }
}

export interface PessoaDaMeta {
  /** Telefone ou, para quem não mostra o telefone, o identificador. null se não veio nenhum. */
  endereco: string | null;
  /** Identificador da pessoa para esta empresa: continua o mesmo se ela esconder o telefone. */
  idNoCanal: string | null;
  nome: string | null;
}

/** Quem está do outro lado: quem mandou a recebida ou quem recebeu a enviada pelo aplicativo. */
export function pessoaDaMeta(mensagem: unknown, contatos: unknown, lado: "from" | "to" = "from"): PessoaDaMeta {
  const m = no(mensagem) ?? {};
  const telefone = texto(m[lado]);
  const idNoCanal = texto(m[`${lado}_user_id`]);
  const lista = listaDe(contatos);
  const contato = lista.find((c) => (telefone && c.wa_id === telefone) || (idNoCanal && c.user_id === idNoCanal))
    ?? (lista.length === 1 ? lista[0] : {});
  const perfil = no(contato.profile) ?? {};
  const usuario = texto(perfil.username);
  return { endereco: telefone ?? idNoCanal, idNoCanal, nome: texto(perfil.name) ?? (usuario && `@${usuario}`) };
}
