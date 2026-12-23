// Situação de entrega do que o CRM enviou, igual para a Meta e o Zernio. Vale para a
// mensagem da conversa e para o disparo da campanha, que pode ainda não ter conversa.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

/**
 * Situações que cada aviso não muda. Os avisos chegam fora de ordem: "entregue"
 * depois de "lida" não pode fazer a mensagem voltar.
 */
const NAO_MUDA: Record<string, string[]> = {
  sent: ["sent", "delivered", "read", "failed"],
  delivered: ["delivered", "read", "failed"],
  read: ["read", "failed"],
  failed: ["failed"],
};

/** `motivo` é o porquê da falha, em português, para quem atende. */
export async function aplicarStatus(
  admin: SupabaseClient, orgId: string, ids: (string | null | undefined)[], aviso: string, motivo?: string,
): Promise<void> {
  // Áudio ouvido é mensagem lida.
  const status = aviso === "played" ? "read" : aviso;
  const conhecidos = ids.filter((id): id is string => !!id);
  if (!NAO_MUDA[status] || conhecidos.length === 0) return;
  const gravados = await Promise.all([
    admin.from("conversation_messages")
      .update({ status, ...(status === "failed" ? { erro_do_envio: motivo ?? null } : {}) })
      .eq("org_id", orgId).eq("direction", "outbound").in("provider_message_id", conhecidos)
      .not("status", "in", `(${NAO_MUDA[status].join(",")})`),
    ...(status === "sent" ? [] : [
      admin.rpc("registrar_status_da_campanha", { p_org: orgId, p_ids: conhecidos, p_status: status, p_motivo: motivo ?? null }),
    ]),
  ]);
  for (const { error } of gravados) if (error) console.error(`[status] ${status} não gravado: ${error.message}`);
}
