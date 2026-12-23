import type { Message } from "@/hooks/useConversations";

/** O PostgREST entrega no máximo 1.000 linhas por leitura. */
export const MENSAGENS_NA_TELA = 1000;

/** Põe as mensagens no lugar delas: a que já está na tela é trocada, e a nova entra pela hora. */
export function comMensagens(antes: readonly Message[], vindas: readonly Message[]): Message[] {
  const porId = new Map(antes.map((m) => [m.id, m]));
  // Numa conversa cortada em 1.000, a que mudou antes do corte ficaria solta no topo.
  const comeco = antes.length >= MENSAGENS_NA_TELA ? antes[0].sent_at : "";
  for (const m of vindas) {
    if (porId.has(m.id) || m.sent_at >= comeco) porId.set(m.id, { ...porId.get(m.id), ...m });
  }
  return [...porId.values()].sort((a, b) => (a.sent_at === b.sent_at ? 0 : a.sent_at < b.sent_at ? -1 : 1));
}

/** O que a pessoa mandou e ainda não está no banco como enviado. */
export interface Envio {
  id: string;
  texto: string;
  nota: boolean;
  quando: string;
  /** Por que não saiu. null: ainda está saindo. */
  falha: string | null;
  semInternet: boolean;
}

/** `Message.status` de uma que ainda está saindo. Só existe na tela. */
export const SAINDO = "saindo";

export interface MensagemNaTela extends Message {
  /** Só está nesta tela: ainda está saindo, ou não chegou ao servidor. */
  soAqui?: Envio;
}

/**
 * As mensagens com o que está saindo no fim. A que falhou no provedor e está sendo mandada de
 * novo continua no lugar dela, como "saindo".
 */
export function comEnvios(mensagens: readonly Message[], envios: readonly Envio[]): MensagemNaTela[] {
  const naConversa = new Set(mensagens.map((m) => m.id));
  const saindo = new Set(envios.filter((e) => e.falha === null).map((e) => e.id));
  return [
    ...mensagens.map((m) => (m.status === "failed" && saindo.has(m.id) ? { ...m, status: SAINDO } : m)),
    ...envios.filter((e) => !naConversa.has(e.id)).map((e): MensagemNaTela => ({
      ...VAZIA,
      id: e.id,
      content: e.texto,
      is_internal_note: e.nota,
      sent_at: e.quando,
      created_at: e.quando,
      status: e.falha === null ? SAINDO : "failed",
      erro_do_envio: e.falha,
      soAqui: e,
    })),
  ];
}

const VAZIA: Omit<Message, "id" | "content" | "is_internal_note" | "sent_at" | "created_at" | "status" | "erro_do_envio"> = {
  conversation_id: "", org_id: "", direction: "outbound", type: "text", media_url: null, is_from_ai: false,
  sent_by: null, provider_message_id: null, scheduled_message_id: null, origem: null, anuncio: null, is_demo: false,
};
