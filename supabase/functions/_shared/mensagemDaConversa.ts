// O que uma mensagem do provedor vira no CRM, recebida ou enviada pelo celular.
// Cada webhook lê o formato dele e entrega neste formato.
import { cortar, textoValido } from "./cortar.ts";

export type No = Record<string, unknown>;
/** O valor, se for um objeto: o corpo do provedor é lido sem confiar no formato. */
export const no = (valor: unknown): No | null => (valor && typeof valor === "object" ? valor as No : null);
export const listaDe = (valor: unknown): No[] => (Array.isArray(valor) ? valor.map((v) => no(v) ?? {}) : []);

export type TipoDeMensagem = "text" | "audio" | "image" | "video" | "document";

export interface Arquivo {
  tipo: Exclude<TipoDeMensagem, "text">;
  /** Pasta no bucket whatsapp-media. */
  pasta: string;
  /** Extensão quando o arquivo vem sem nome. */
  ext: string;
  /** Nome original, só do documento: foto e vídeo não têm nome útil. */
  nome?: string | null;
  mimetype?: string | null;
}

export interface MensagemLida {
  tipo: TipoDeMensagem;
  /** Texto ou legenda; vazio quando não há. */
  texto: string;
  /** O que aparece na lista de conversas. */
  previa: string;
  arquivo: Arquivo | null;
}

export const PREVIA_DO_AUDIO = "🎤 Áudio";
const TAMANHO_DA_PREVIA = 120;

const FORMATOS = {
  image: { tipo: "image", pasta: "imagem", ext: "jpg", rotulo: "📷 Foto" },
  video: { tipo: "video", pasta: "video", ext: "mp4", rotulo: "🎥 Vídeo" },
  document: { tipo: "document", pasta: "documento", ext: "bin", rotulo: "📎 Documento" },
  sticker: { tipo: "image", pasta: "figurinha", ext: "webp", rotulo: "🈁 Figurinha" },
  audio: { tipo: "audio", pasta: "audio", ext: "ogg", rotulo: PREVIA_DO_AUDIO },
} as const;
export type Formato = keyof typeof FORMATOS;

/** Mensagem de texto. null quando não sobra nada para mostrar. */
export function mensagemDeTexto(texto: unknown, previa?: string): MensagemLida | null {
  const t = typeof texto === "string" ? textoValido(texto) : "";
  return t.trim() ? { tipo: "text", texto: t, previa: cortar(previa ?? t, TAMANHO_DA_PREVIA), arquivo: null } : null;
}

/** Foto, vídeo, documento, figurinha ou áudio, com a legenda quando há. */
export function mensagemComArquivo(
  formato: Formato,
  dados: { legenda?: unknown; nome?: unknown; mimetype?: unknown } = {},
): MensagemLida {
  const { rotulo, ...arquivo } = FORMATOS[formato];
  const [icone] = rotulo.split(" ");
  const legenda = typeof dados.legenda === "string" ? textoValido(dados.legenda).trim() : "";
  const textoOuNulo = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    tipo: arquivo.tipo,
    texto: legenda,
    previa: cortar(legenda ? `${icone} ${legenda}` : rotulo, TAMANHO_DA_PREVIA),
    arquivo: { ...arquivo, nome: formato === "document" ? textoOuNulo(dados.nome) : null, mimetype: textoOuNulo(dados.mimetype) },
  };
}

/** Localização vira texto com o link do mapa. */
export function mensagemDeLocal(local: { nome?: string | null; endereco?: string | null; latitude?: unknown; longitude?: unknown }): MensagemLida | null {
  const onde = [local.nome, local.endereco].filter(Boolean).join(", ") || "Localização";
  const { latitude, longitude } = local;
  return mensagemDeTexto(`📍 ${onde} (${latitude}, ${longitude}) https://maps.google.com/?q=${latitude},${longitude}`, `📍 ${onde}`);
}

/** Cartão de contato: nome e telefone de cada um. */
export function mensagemDeContatos(contatos: { nome?: string | null; telefone?: string | null }[]): MensagemLida | null {
  const linhas = contatos.map((c) => [c.nome, c.telefone].filter(Boolean).join(" · ")).filter(Boolean);
  return mensagemDeTexto(`👤 Contato: ${linhas.join("; ") || "sem dados"}`);
}

/** Pedido montado no catálogo do WhatsApp. */
export function mensagemDePedido(itens: number, recado?: unknown): MensagemLida | null {
  const quantos = itens > 0 ? `, ${itens} ${itens === 1 ? "item" : "itens"}` : "";
  const texto = typeof recado === "string" && recado.trim() ? `: ${recado.trim()}` : "";
  return mensagemDeTexto(`🛒 Pedido pelo catálogo${quantos}${texto}`);
}

const UM_MINUTO_MS = 60_000;

/**
 * A hora que vale para a mensagem. No dia a dia é a da chegada: tem milésimos e
 * mantém a ordem de quem manda várias seguidas. A do provedor vale quando a
 * mensagem demorou a chegar (servidor fora do ar, conexão caída).
 */
export function horaDaMensagem(doProvedor: Date | null, chegouEm: Date): Date {
  const atraso = doProvedor ? chegouEm.getTime() - doProvedor.getTime() : 0;
  return doProvedor && atraso > UM_MINUTO_MS ? doProvedor : chegouEm;
}

/** Data a partir de segundos, em número, texto ou no formato { low } do WhatsApp. null se não for data. */
export function dataEmSegundos(valor: unknown): Date | null {
  const bruto = valor && typeof valor === "object" ? (valor as { low?: unknown }).low : valor;
  const segundos = Number(bruto);
  return Number.isFinite(segundos) && segundos > 0 ? new Date(segundos * 1000) : null;
}
