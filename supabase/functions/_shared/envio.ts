// Envio de uma mensagem pelo provedor da conta: Evolution, Meta ou Zernio. É o único
// lugar que fala com eles para mandar mensagem.
//
// Nada aqui lança. Toda falha volta com o motivo em português (motivoDaFalha.ts),
// para aparecer na conversa: antes a maioria dos envios só marcava que falhou.
import { bytesParaBase64 } from "./audio.ts";
import {
  contaConectadaNoZernio, nomeDoCanal, GRAPH_API, ZERNIO_API, type ContaCanal, type CredenciaisEvolution, type CredenciaisMeta,
} from "./canal.ts";
import { rotaDaInstancia } from "./evolution.ts";
import { listaDe, no, type No } from "./mensagemDaConversa.ts";
import {
  CANAL_DESLIGADO, motivoDaEvolution, motivoDaMeta, motivoDoZernio, motivoSemResposta, soDestaPessoa, soDestaPessoaNoZernio,
} from "./motivoDaFalha.ts";
import { paraQuem } from "./telefone.ts";

/** Um servidor travado não prende a function. */
const TEMPO_MS = 15_000;
/** Com arquivo, o provedor ainda baixa ou converte antes de responder. */
const TEMPO_COM_ARQUIVO_MS = 40_000;

const EXCESSO = 429;
/** Limites de envio da Meta: do número, da conta do WhatsApp e do aplicativo. */
const EXCESSOS_DA_META = [130429, 80007, 4];
/** O Zernio conta os pedidos por minuto, e as respostas aos clientes usam o mesmo limite. */
const FOLGA_NO_ZERNIO = 10;

export interface Destino {
  /** Telefone ou, de quem não mostra o telefone, o identificador no WhatsApp. */
  phone_number: string;
  channel?: string | null;
  /** Conversa no Zernio, que só responde dentro dela. */
  provider_conversation_id?: string | null;
}

/** Arquivo que o provedor baixa pelo link. */
export interface ArquivoPorLink {
  tipo: "image" | "video" | "document";
  link: string;
  nome?: string | null;
}

export interface ResultadoEnvio {
  ok: boolean;
  providerMessageId: string | null;
  /** Por que não saiu, para quem atende. */
  motivo?: string;
  /** Código do erro na Meta. */
  codigo?: number;
  /** O provedor não confirmou: a mensagem pode ter chegado, e repetir pode duplicar. */
  incerto?: boolean;
  /** O provedor pediu para ir mais devagar: quem manda para muita gente espera o próximo minuto. */
  espere?: boolean;
  /** A falha é desta pessoa: as mensagens para os outros podem sair. */
  daPessoa?: boolean;
}
type Detalhes = Pick<ResultadoEnvio, "codigo" | "incerto" | "espere" | "daPessoa">;

/** O Zernio devolve também a conversa dele: é nela que a próxima resposta entra. */
export interface EnvioQueAbreConversa extends ResultadoEnvio {
  providerConversationId: string | null;
}

const falha = (motivo: string, detalhes: Detalhes = {}): ResultadoEnvio => ({ ok: false, providerMessageId: null, motivo, ...detalhes });
const enviada = (id: unknown): ResultadoEnvio => ({ ok: true, providerMessageId: typeof id === "string" && id ? id : null });

interface Resposta {
  aceitou: boolean;
  status: number;
  corpo: No;
  cabecalhos?: Headers;
  /** Preenchido quando não houve resposta. */
  silencio?: ResultadoEnvio;
}

async function pedir(quem: string, url: string, cabecalhos: Record<string, string>, corpo: No | FormData, tempo: number): Promise<Resposta> {
  const form = corpo instanceof FormData;
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: form ? cabecalhos : { "Content-Type": "application/json", ...cabecalhos },
      body: form ? corpo : JSON.stringify(corpo),
      signal: AbortSignal.timeout(tempo),
    });
    const lido = no(await resp.json().catch(() => null)) ?? {};
    // Só o corpo do erro vai para o log: o do pedido tem a mensagem do cliente.
    if (!resp.ok) console.error(`[envio] ${quem} recusou (${resp.status}): ${JSON.stringify(lido).slice(0, 300)}`);
    return { aceitou: resp.ok, status: resp.status, corpo: lido, cabecalhos: resp.headers };
  } catch (e) {
    console.error(`[envio] ${quem} não respondeu: ${e instanceof Error ? e.message : e}`);
    const demorou = e instanceof Error && e.name === "TimeoutError";
    return { aceitou: false, status: 0, corpo: {}, silencio: falha(motivoSemResposta(quem, demorou), { incerto: demorou }) };
  }
}

export async function mandarPelaEvolution(
  evolution: CredenciaisEvolution, rota: "sendText" | "sendMedia" | "sendWhatsAppAudio", corpo: No, tempo = TEMPO_MS,
): Promise<ResultadoEnvio> {
  const r = await pedir(
    "o servidor Evolution", rotaDaInstancia(evolution.server_url, `/message/${rota}`, evolution.instance_name),
    { apikey: evolution.api_key }, corpo, tempo,
  );
  if (r.silencio) return r.silencio;
  return r.aceitou ? enviada(no(r.corpo.key)?.id) : falha(motivoDaEvolution(r.status, r.corpo), { espere: r.status === EXCESSO });
}

export async function mandarPelaMeta(
  meta: Pick<CredenciaisMeta, "phone_number_id" | "access_token">, destino: string, corpo: No, tempo = TEMPO_MS,
): Promise<ResultadoEnvio> {
  const r = await pedir(
    "a Meta", `${GRAPH_API}/${meta.phone_number_id}/messages`, { Authorization: `Bearer ${meta.access_token}` },
    { messaging_product: "whatsapp", ...paraQuem(destino), ...corpo }, tempo,
  );
  if (r.silencio) return r.silencio;
  if (r.aceitou) return enviada(listaDe(r.corpo.messages)[0]?.id);
  const erro = no(r.corpo.error) ?? {};
  const codigo = Number(erro.code) || undefined;
  return falha(motivoDaMeta(codigo, String(no(erro.error_data)?.details ?? erro.message ?? "")), {
    codigo, incerto: r.status >= 500, espere: r.status === EXCESSO || EXCESSOS_DA_META.includes(codigo ?? 0), daPessoa: soDestaPessoa(codigo),
  });
}

/**
 * `caminho` depois de /inbox/conversations: vazio abre uma conversa. A chave de
 * repetição é o que a documentação pede para um pedido não virar duas mensagens.
 */
export async function mandarPeloZernio(
  apiKey: string, canal: string, caminho: string, corpo: No, tempo = TEMPO_MS,
): Promise<EnvioQueAbreConversa> {
  const r = await pedir(
    "o Zernio", `${ZERNIO_API}/inbox/conversations${caminho}`,
    { Authorization: `Bearer ${apiKey}`, "Idempotency-Key": crypto.randomUUID() }, corpo, tempo,
  );
  if (r.silencio) return { ...r.silencio, providerConversationId: null };
  const restam = r.cabecalhos?.get("x-ratelimit-remaining");
  const espere = r.status === EXCESSO || (!!restam && Number(restam) < FOLGA_NO_ZERNIO);
  if (!r.aceitou) {
    const codigo = Number(no(r.corpo.platformError)?.code) || undefined;
    const detalhes = { codigo, incerto: r.status >= 500, espere, daPessoa: soDestaPessoaNoZernio(canal, r.corpo) };
    return { ...falha(motivoDoZernio(canal, r.status, r.corpo), detalhes), providerConversationId: null };
  }
  const dados = no(r.corpo.data) ?? {};
  return {
    ...enviada(dados.messageId), espere,
    providerConversationId: typeof dados.conversationId === "string" ? dados.conversationId : null,
  };
}

async function responderNoZernio(conta: ContaCanal, destino: Destino, corpo: No, tempo: number): Promise<ResultadoEnvio> {
  const canal = destino.channel ?? conta.channel;
  if (!destino.provider_conversation_id) {
    return falha(`Pelo Zernio, só dá para responder depois que o cliente escreve. Espere a mensagem dele no ${nomeDoCanal(canal)}.`);
  }
  const zernio = conta.zernio!;
  const accountId = zernio.account_id ?? await contaConectadaNoZernio(zernio, canal);
  if (!accountId) return falha(`Nenhuma conta do ${nomeDoCanal(canal)} está conectada no Zernio. Veja em Configurações > Canais.`);
  return mandarPeloZernio(
    zernio.api_key, canal, `/${encodeURIComponent(destino.provider_conversation_id)}/messages`, { accountId, ...corpo }, tempo,
  );
}

/** Texto, com ou sem arquivo, pela conta em que a conversa entrou. */
export async function enviarPelaConta(
  conta: ContaCanal, destino: Destino, texto: string, arquivo: ArquivoPorLink | null = null,
): Promise<ResultadoEnvio> {
  const tempo = arquivo ? TEMPO_COM_ARQUIVO_MS : TEMPO_MS;
  const nome = arquivo?.nome || undefined;

  if (conta.provider === "evolution" && conta.evolution) {
    const number = destino.phone_number;
    return arquivo
      ? mandarPelaEvolution(conta.evolution, "sendMedia", { number, mediatype: arquivo.tipo, media: arquivo.link, caption: texto, fileName: nome }, tempo)
      : mandarPelaEvolution(conta.evolution, "sendText", { number, text: texto });
  }
  if (conta.provider === "meta_official" && conta.meta) {
    return mandarPelaMeta(conta.meta, destino.phone_number, arquivo
      ? {
        type: arquivo.tipo,
        [arquivo.tipo]: { link: arquivo.link, caption: texto || undefined, filename: arquivo.tipo === "document" ? nome : undefined },
      }
      : { type: "text", text: { body: texto } }, tempo);
  }
  if (conta.provider === "zernio" && conta.zernio) {
    return responderNoZernio(conta, destino, arquivo
      ? { message: texto || undefined, attachmentUrl: arquivo.link, attachmentType: arquivo.tipo === "document" ? "file" : arquivo.tipo, attachmentName: nome }
      : { message: texto }, tempo);
  }
  return falha(CANAL_DESLIGADO);
}

/**
 * Resposta em áudio (MP3). `link` guarda o arquivo e devolve o endereço dele: só o
 * Zernio precisa. Quem chama manda em texto se o áudio não for aceito.
 */
export async function enviarAudioPelaConta(
  conta: ContaCanal, destino: Destino, audio: { bytes: Uint8Array; link: () => Promise<string | null> },
): Promise<ResultadoEnvio> {
  if (conta.provider === "evolution" && conta.evolution) {
    // `encoding` faz a Evolution converter para o formato da mensagem de voz.
    return mandarPelaEvolution(conta.evolution, "sendWhatsAppAudio", {
      number: destino.phone_number, audio: bytesParaBase64(audio.bytes), encoding: true,
    }, TEMPO_COM_ARQUIVO_MS);
  }
  if (conta.provider === "meta_official" && conta.meta) {
    // A Meta recebe o arquivo antes e depois a mensagem que aponta para ele.
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", "audio/mpeg");
    form.append("file", new Blob([audio.bytes as unknown as BlobPart], { type: "audio/mpeg" }), "resposta.mp3");
    const subida = await pedir(
      "a Meta", `${GRAPH_API}/${conta.meta.phone_number_id}/media`, { Authorization: `Bearer ${conta.meta.access_token}` }, form, TEMPO_COM_ARQUIVO_MS,
    );
    if (!subida.aceitou || !subida.corpo.id) return falha("A Meta não aceitou o arquivo de áudio.");
    return mandarPelaMeta(conta.meta, destino.phone_number, { type: "audio", audio: { id: subida.corpo.id } });
  }
  if (conta.provider === "zernio" && conta.zernio) {
    const link = await audio.link();
    if (!link) return falha("Não foi possível guardar o áudio.");
    // Sem `voiceNote`: mensagem de voz exige OGG com Opus, e o áudio é MP3.
    return responderNoZernio(conta, destino, { attachmentUrl: link, attachmentType: "audio" }, TEMPO_COM_ARQUIVO_MS);
  }
  return falha(CANAL_DESLIGADO);
}
