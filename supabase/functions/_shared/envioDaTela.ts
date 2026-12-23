// O que a equipe escreve numa conversa, na tela. Um caminho só para os três
// provedores: evolution-send-message, meta-send-message e zernio-send-message chamam
// daqui, e a mensagem sai pelo provedor em que a conversa entrou.
//
// Recebe { conversation_id, content, envio_id }. O envio_id é o id que a tela dá à
// mensagem: pedir o mesmo de novo, porque a resposta se perdeu ou porque ela falhou,
// nunca deixa duas na conversa nem manda duas ao cliente.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { enxerga, FORA_DA_CARTEIRA } from "./carteira.ts";
import { COLUNAS_DO_ENVIO, enviarNaConversa, reenviarNaConversa, type ConversaParaEnvio } from "./entrega.ts";
import { TETOS, dentroDosTetos, reservarNoBanco } from "./limite.ts";
import { usuarioAtivo } from "./usuario.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
/** Limite do WhatsApp para uma mensagem de texto. */
const MAX_TEXTO = 4096;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export async function enviarDaTela(req: Request, criarAdmin: () => SupabaseClient): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = criarAdmin();
    // Só quem está ativo e aprovado na empresa envia (achado EDGE-CANAIS-3).
    const sessao = await usuarioAtivo(req, admin);
    if (sessao.ok === false) return json({ error: sessao.erro }, sessao.status);
    const { userId, orgId } = sessao.usuario;

    const { conversation_id, content, envio_id } = await req.json().catch(() => ({}));
    const texto = typeof content === "string" ? content : "";
    const envioId = typeof envio_id === "string" && UUID.test(envio_id) ? envio_id : null;
    if (!conversation_id || !texto.trim()) return json({ error: "Informe conversation_id e content." }, 400);
    if (texto.length > MAX_TEXTO) return json({ error: `A mensagem tem mais de ${MAX_TEXTO} caracteres; divida em duas.` }, 400);

    const [{ data }, { data: jaPedida }] = await Promise.all([
      admin.from("conversations").select(COLUNAS_DO_ENVIO).eq("id", conversation_id).maybeSingle(),
      envioId
        ? admin.from("conversation_messages").select("*").eq("id", envioId).eq("conversation_id", conversation_id).maybeSingle()
        : { data: null },
    ]);
    const conversa = data as unknown as ConversaParaEnvio | null;
    if (!conversa) return json({ error: "Conversa não encontrada" }, 404);
    // A conversa precisa ser da empresa e da carteira de quem envia.
    if (conversa.org_id !== orgId) return json({ error: "Sem acesso a esta conversa" }, 403);
    if (!(await enxerga(req, sessao.usuario, "conversations", conversa.id))) {
      return json({ error: FORA_DA_CARTEIRA.conversations }, 403);
    }

    if (jaPedida && jaPedida.status !== "failed") return json({ ok: true, mensagem: jaPedida });

    // Teto de envios por pessoa (achado EDGE-CANAIS-2), logo antes de enviar: pedido
    // inválido e conversa de demonstração não gastam vaga. A mesma mensagem pedida de
    // novo enquanto a primeira ainda espera o provedor sairia duas vezes.
    if (!conversa.is_demo) {
      const tetos = [TETOS.envioMinuto(orgId, userId), TETOS.envioHora(orgId, userId)];
      if (envioId) tetos.unshift(TETOS.mesmoEnvio(envioId, !!jaPedida));
      const teto = await dentroDosTetos(tetos, reservarNoBanco(admin));
      if (teto.ok === false) return json({ error: teto.erro }, teto.status);
    }

    const r = jaPedida
      ? await reenviarNaConversa(admin, conversa, jaPedida.id)
      : await enviarNaConversa(admin, conversa, { ...(envioId ? { id: envioId } : {}), texto, sent_by: userId });
    if (!r) return json({ error: "Esta mensagem já foi enviada." }, 409);
    if (!r.ok) return json({ error: r.motivo, code: r.codigo, mensagem: r.mensagem ?? null }, 400);
    return json({
      ok: true,
      mensagem: r.mensagem ?? null,
      ...(r.simulada ? { simulated: true } : {}),
      // Já saiu: devolver erro faria a pessoa mandar de novo.
      ...(r.semRegistro ? { warning: "Enviada, mas não ficou registrada no histórico." } : {}),
    });
  } catch (err) {
    console.error("[envio da tela]", err instanceof Error ? err.message : err);
    return json({ error: "Não foi possível enviar agora. Tente de novo." }, 500);
  }
}
