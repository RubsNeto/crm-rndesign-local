// Mensagem que o CRM manda numa conversa que já existe: a que a equipe escreve, a da
// IA, a agendada, a da pesquisa de satisfação, a do acompanhamento automático e a da API.
//
// Sai pela conta em que a conversa entrou (canal.ts) e fica na conversa, também
// quando falha, com o motivo. A prévia da lista só muda quando a mensagem saiu.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { linkTemporarioDoAudio, salvarAudioNoBucket } from "./audio.ts";
import { contaDaConversa } from "./canal.ts";
import { cortar } from "./cortar.ts";
import { registrarEnvioSimulado } from "./demo.ts";
import { enviarAudioPelaConta, enviarPelaConta, type ArquivoPorLink, type ResultadoEnvio } from "./envio.ts";
import { gravarEnviada, type MensagemGravada } from "./envioDoCrm.ts";
import { mensagemComArquivo } from "./mensagemDaConversa.ts";
import { CANAL_DESLIGADO } from "./motivoDaFalha.ts";
import { enviarTemplate, type ModeloPronto } from "./templateWhatsapp.ts";

export interface ConversaParaEnvio {
  id: string;
  org_id: string;
  provider: string;
  phone_number: string;
  channel?: string | null;
  provider_conversation_id?: string | null;
  channel_account_id?: string | null;
  is_demo?: boolean | null;
}
export const COLUNAS_DO_ENVIO =
  "id, org_id, provider, phone_number, channel, provider_conversation_id, channel_account_id, is_demo";

export interface Autoria {
  /** Quem da equipe escreveu. Vazio: saiu sozinha. */
  sent_by?: string | null;
  is_from_ai?: boolean;
  scheduled_message_id?: string | null;
  /** Saiu de uma automação: não conta como atendimento. */
  origem?: "automacao";
}

export interface MensagemDoCrm extends Autoria {
  /** O id que a tela já deu à mensagem: pedir o mesmo envio de novo acha esta aqui. */
  id?: string;
  texto: string;
  /** `guardado`: o caminho no bucket ou o endereço público, que é o que a conversa mostra. */
  arquivo?: (ArquivoPorLink & { guardado: string }) | null;
  /** O texto falado (MP3), para ir como áudio. Se o canal não aceitar, vai o texto. */
  voz?: Uint8Array | null;
}

export interface Entrega extends ResultadoEnvio {
  mensagemId: string | null;
  /** Como ficou na conversa, para a tela mostrar sem ler tudo de novo. */
  mensagem?: MensagemGravada | null;
  comoAudio?: boolean;
  /** Conversa de demonstração: nada saiu. */
  simulada?: boolean;
  /** Saiu, mas não ficou gravada na conversa. */
  semRegistro?: boolean;
}

/** A conversa sobe na lista com esta prévia. `mais` são outras mudanças na conversa. */
async function marcarUltimaMensagem(
  admin: SupabaseClient, conversaId: string, previa: string, mais: Record<string, unknown> = {},
): Promise<void> {
  const agora = new Date().toISOString();
  const { error } = await admin.from("conversations")
    .update({ last_message_at: agora, last_message_preview: cortar(previa, 120), updated_at: agora, ...mais })
    .eq("id", conversaId);
  if (error) console.error(`[entrega] a prévia da conversa ${conversaId} não mudou: ${error.message}`);
}

/** O que saiu e, quando foi áudio, onde ele ficou guardado. */
type Mandada = ResultadoEnvio & { audio?: { guardado: string | null } };

async function mandar(
  admin: SupabaseClient, conversa: ConversaParaEnvio, { texto, arquivo, voz }: Pick<MensagemDoCrm, "texto" | "arquivo" | "voz">,
): Promise<Mandada> {
  const conta = await contaDaConversa(admin, conversa);
  if (!conta) return { ok: false, providerMessageId: null, motivo: CANAL_DESLIGADO };
  if (voz) {
    let guardado: string | null = null;
    const guardar = async () =>
      guardado ??= await salvarAudioNoBucket(admin, conversa.org_id, conversa.id, voz, `ia-${crypto.randomUUID()}.mp3`, "audio/mpeg");
    const envio = await enviarAudioPelaConta(conta, conversa, {
      bytes: voz,
      link: async () => {
        const caminho = await guardar();
        return caminho && await linkTemporarioDoAudio(admin, caminho);
      },
    });
    if (envio.ok) return { ...envio, audio: { guardado: await guardar() } };
    // A voz é opcional: o cliente nunca fica sem resposta por causa dela.
    console.error(`[entrega] áudio não aceito (${envio.motivo}): vai em texto.`);
  }
  return enviarPelaConta(conta, conversa, texto, arquivo);
}

/** Números de demonstração são inventados: mandar de verdade acertaria um desconhecido. */
async function simular(
  admin: SupabaseClient, conversa: ConversaParaEnvio, texto: string, autoria: Autoria & { id?: string },
): Promise<Entrega> {
  const mensagem = await registrarEnvioSimulado(admin, {
    id: autoria.id, conversationId: conversa.id, orgId: conversa.org_id, content: texto, sentBy: autoria.sent_by, isFromAi: autoria.is_from_ai,
  });
  return { ok: true, providerMessageId: mensagem.provider_message_id as string, mensagemId: mensagem.id, mensagem, simulada: true };
}

/** Deixa na conversa o que saiu ou o que falhou. `naConversa` são outras mudanças nela quando saiu. */
async function registrar(
  admin: SupabaseClient, conversa: ConversaParaEnvio, envio: ResultadoEnvio,
  mensagem: Autoria & { content: string; [campo: string]: unknown }, previa: string, naConversa: Record<string, unknown> = {},
): Promise<Entrega> {
  const { gravada, error } = await gravarEnviada(admin, {
    ...mensagem,
    conversation_id: conversa.id,
    org_id: conversa.org_id,
    provider_message_id: envio.providerMessageId,
    status: envio.ok ? "sent" : "failed",
    erro_do_envio: envio.motivo ?? null,
  });
  if (error) console.error(`[entrega] ${envio.ok ? "enviada" : "falha"} não gravada (${envio.providerMessageId}): ${error.message}`);
  if (envio.ok) await marcarUltimaMensagem(admin, conversa.id, previa, naConversa);
  return { ...envio, mensagemId: gravada?.id ?? null, mensagem: gravada, ...(envio.ok && error ? { semRegistro: true } : {}) };
}

export async function enviarNaConversa(
  admin: SupabaseClient, conversa: ConversaParaEnvio, { texto, arquivo, voz, ...autoria }: MensagemDoCrm,
): Promise<Entrega> {
  if (conversa.is_demo) return simular(admin, conversa, texto, autoria);
  const { audio, ...envio } = await mandar(admin, conversa, { texto, arquivo, voz });
  const entrega = await registrar(admin, conversa, envio, {
    ...autoria,
    content: texto,
    ...(arquivo ? { type: arquivo.tipo, media_url: arquivo.guardado } : {}),
    // O texto fica junto do áudio: é o que a IA lê depois e o que a conversa mostra.
    ...(audio ? { type: "audio", media_url: audio.guardado } : {}),
  }, arquivo ? mensagemComArquivo(arquivo.tipo, { legenda: texto }).previa : texto);
  return { ...entrega, comoAudio: !!audio };
}

/** Modelo aprovado: é o que chega quando faz mais de 24 horas que o cliente não escreve. */
export async function enviarModeloNaConversa(
  admin: SupabaseClient, conversa: ConversaParaEnvio, modelo: ModeloPronto, autoria: Autoria = {},
): Promise<Entrega> {
  if (conversa.is_demo) return simular(admin, conversa, modelo.texto, autoria);
  const { providerConversationId, ...envio } = await enviarTemplate(modelo.canal, conversa.phone_number, modelo.template, modelo.params);
  // O Zernio só responde dentro da conversa dele: sem guardar qual é, a que começou por
  // aqui não aceitaria texto quando o cliente respondesse.
  const abriu = !conversa.provider_conversation_id && providerConversationId;
  return registrar(
    admin, conversa, envio, { ...autoria, content: modelo.texto }, modelo.texto, abriu ? { provider_conversation_id: providerConversationId } : {},
  );
}

/**
 * Tenta de novo uma mensagem de texto que falhou, na mesma linha: a conversa não fica
 * com duas. null quando ela não existe mais como falha (outra pessoa já reenviou).
 */
export async function reenviarNaConversa(
  admin: SupabaseClient, conversa: ConversaParaEnvio, mensagemId: string,
): Promise<Entrega | null> {
  // A hora muda antes do envio: se o provedor entregar e a resposta dele não chegar
  // aqui, o aviso de enviada acha esta mensagem pela hora (registrar_enviada_por_fora).
  const { data: mensagem, error } = await admin.from("conversation_messages")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", mensagemId).eq("conversation_id", conversa.id)
    .eq("direction", "outbound").eq("type", "text").eq("status", "failed").eq("is_internal_note", false)
    .select("id, content, scheduled_message_id").maybeSingle();
  if (error) throw new Error(`mensagem a reenviar não lida: ${error.message}`);
  if (!mensagem?.content) return null;

  const texto = mensagem.content as string;
  const envio = await mandar(admin, conversa, { texto });
  const { data: gravada, error: naoGravou } = await admin.from("conversation_messages")
    .update(envio.ok
      ? { status: "sent", provider_message_id: envio.providerMessageId, erro_do_envio: null }
      : { erro_do_envio: envio.motivo ?? null })
    .eq("id", mensagemId).select("*").maybeSingle();
  if (naoGravou) console.error(`[entrega] reenvio de ${mensagemId} não gravado: ${naoGravou.message}`);
  if (envio.ok) {
    await marcarUltimaMensagem(admin, conversa.id, texto);
    if (mensagem.scheduled_message_id) {
      await admin.from("scheduled_messages").update({ status: "sent", sent_at: new Date().toISOString(), error_msg: null })
        .eq("id", mensagem.scheduled_message_id).eq("status", "failed");
    }
  }
  return { ...envio, mensagemId, mensagem: gravada, ...(envio.ok && naoGravou ? { semRegistro: true } : {}) };
}
