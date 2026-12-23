// O que o CRM envia volta como aviso de "mensagem enviada" no webhook do
// provedor, igual ao que alguém digita no celular. Para os dois não se
// confundirem, todo envio do CRM deixa o id do provedor na mensagem da conversa
// ou, quando não vira mensagem de conversa, em envios_do_crm.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const VALOR_REPETIDO = "23505";

/**
 * Guarda o id de um envio. Nunca lança: a mensagem já saiu, e sem o registro o
 * pior caso é ela aparecer na conversa como enviada por fora.
 */
export async function registrarEnvio(admin: SupabaseClient, orgId: string, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const { error } = await admin.rpc("registrar_envio_do_crm", { p_org: orgId, p_ids: [id] });
  if (error) console.error(`[envio] ${id} não ficou registrado: ${error.message}`);
}

/** Uma linha de conversation_messages, como o banco a gravou. */
export type MensagemGravada = Record<string, unknown> & { id: string };

export interface EnviadaPeloCrm {
  /** O id que a tela já deu à mensagem. */
  id?: string;
  conversation_id: string;
  org_id: string;
  provider_message_id?: string | null;
  [campo: string]: unknown;
}

/**
 * Grava na conversa uma mensagem que o CRM enviou. Se o aviso do provedor chegou
 * antes e ela já entrou como enviada por fora, é corrigida: devolver erro faria
 * a pessoa reenviar o que já saiu.
 */
export async function gravarEnviada(
  admin: SupabaseClient, mensagem: EnviadaPeloCrm,
): Promise<{ gravada: MensagemGravada | null; error: { message: string } | null }> {
  const { id, ...campos } = { direction: "outbound", type: "text", status: "sent", ...mensagem };
  const linha: Record<string, unknown> = id ? { id, ...campos } : campos;
  const { data, error } = await admin.from("conversation_messages").insert(linha).select("*").single();
  if (error?.code !== VALOR_REPETIDO || !mensagem.provider_message_id) return { gravada: data ?? null, error };
  // A que já entrou fica com o id dela: a tela pode estar mostrando.
  const { data: corrigida, error: erroAoCorrigir } = await admin.from("conversation_messages")
    .update({ origem: null, ...campos })
    .eq("org_id", mensagem.org_id).eq("provider_message_id", mensagem.provider_message_id)
    .select("*").maybeSingle();
  return { gravada: corrigida ?? null, error: erroAoCorrigir };
}
