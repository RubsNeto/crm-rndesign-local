// Envia um modelo aprovado dentro de uma conversa do WhatsApp oficial.
//
// É o caminho do atendente quando a janela de 24h fechou: texto livre a Meta
// recusa, modelo aprovado chega. A tela manda conversation_id, o nome e o
// idioma do modelo e os valores das variáveis. O corpo do modelo é lido de
// novo no provedor aqui (o que a tela mostrou pode estar desatualizado, e o
// texto gravado na conversa não pode depender do que o navegador enviou).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { prepararModelo } from "../_shared/templateWhatsapp.ts";
import { contaDaConversa } from "../_shared/canal.ts";
import { COLUNAS_DO_ENVIO, enviarModeloNaConversa, type ConversaParaEnvio } from "../_shared/entrega.ts";
import { CANAL_DESLIGADO } from "../_shared/motivoDaFalha.ts";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { enxerga, FORA_DA_CARTEIRA } from "../_shared/carteira.ts";
import { servir } from "../_shared/distribuicao.ts";
import { TETOS, dentroDosTetos, reservarNoBanco } from "../_shared/limite.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Tetos da entrada, conferidos antes de qualquer chamada ao provedor.
const MAX_NOME_TEMPLATE = 512;
const MAX_IDIOMA = 20;
const MAX_VARIAVEIS = 20;

// Modelo é mensagem paga: uma pessoa não dispara mais que isto na mesma
// conversa por minuto (conta toda mensagem que ela enviou ali).
const MAX_ENVIOS_POR_MINUTO = 10;
const JANELA_LIMITE_MS = 60_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Só quem está ativo e aprovado na empresa envia (achado EDGE-CANAIS-3).
    const sessao = await usuarioAtivo(req, admin);
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
    const { userId, orgId } = sessao.usuario;

    const payload = await req.json().catch(() => ({}));
    const conversationId = typeof payload.conversation_id === "string" ? payload.conversation_id : "";
    const templateName = typeof payload.template_name === "string" ? payload.template_name.trim() : "";
    const templateLanguage = typeof payload.template_language === "string" ? payload.template_language.trim() : "";
    const paramsValidos = Array.isArray(payload.params) && payload.params.every((p: unknown) => typeof p === "string");
    if (!conversationId || !templateName || !templateLanguage || !paramsValidos) {
      return json({ error: "Informe conversation_id, template_name, template_language e params." }, 400);
    }
    if (
      templateName.length > MAX_NOME_TEMPLATE || templateLanguage.length > MAX_IDIOMA
      || payload.params.length > MAX_VARIAVEIS
    ) {
      return json({ error: "Modelo ou variáveis fora do tamanho aceito." }, 400);
    }

    const { data } = await admin.from("conversations").select(COLUNAS_DO_ENVIO).eq("id", conversationId).maybeSingle();
    const conversation = data as unknown as ConversaParaEnvio | null;
    if (!conversation) return json({ error: "Conversa não encontrada" }, 404);

    // A conversa precisa ser da empresa de quem envia.
    if (conversation.org_id !== orgId) return json({ error: "Sem acesso a esta conversa" }, 403);
    if (!(await enxerga(req, sessao.usuario, "conversations", conversationId))) {
      return json({ error: FORA_DA_CARTEIRA.conversations }, 403);
    }

    const { provider } = conversation;
    if (conversation.channel !== "whatsapp" || (provider !== "meta_official" && provider !== "zernio")) {
      return json({ error: "Modelos só existem no WhatsApp pela API oficial (Meta) ou pelo Zernio." }, 400);
    }

    const { count: enviosRecentes, error: limiteError } = await admin
      .from("conversation_messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", conversationId)
      .eq("sent_by", userId)
      .eq("direction", "outbound")
      .gt("sent_at", new Date(Date.now() - JANELA_LIMITE_MS).toISOString());
    if (limiteError) throw limiteError;
    if ((enviosRecentes ?? 0) >= MAX_ENVIOS_POR_MINUTO) {
      return json({ error: "Muitos envios seguidos nesta conversa. Aguarde um minuto e tente de novo." }, 429);
    }

    // O modelo sai pelo número em que a conversa entrou.
    const conta = await contaDaConversa(admin, conversation);
    if (!conta) return json({ error: CANAL_DESLIGADO }, 400);
    const preparar = await prepararModelo(admin, conta, { nome: templateName, idioma: templateLanguage });
    const modelo = "erro" in preparar ? preparar : preparar(payload.params);
    if ("erro" in modelo) return json({ error: modelo.erro }, 400);

    // Teto de envios por pessoa (achado EDGE-CANAIS-2), somado ao teto por
    // conversa acima: N conversas não dão mais N×10 modelos por minuto.
    if (!conversation.is_demo) {
      const teto = await dentroDosTetos([TETOS.envioMinuto(orgId, userId), TETOS.envioHora(orgId, userId)], reservarNoBanco(admin));
      if (!teto.ok) return json({ error: teto.erro }, teto.status);
    }

    const r = await enviarModeloNaConversa(admin, conversation, modelo, { sent_by: userId });
    if (!r.ok) return json({ error: r.motivo, code: r.codigo, message_id: r.mensagemId }, 400);
    // Sem registro, o modelo já saiu (e foi cobrado): devolver erro faria a pessoa
    // reenviar e o cliente receber duas vezes.
    return json({ ok: true, provider_message_id: r.providerMessageId, content: modelo.texto, ...(r.simulada ? { simulated: true } : {}) });
  } catch (err) {
    console.error("[send-template-message]", err);
    return json({ error: "Não foi possível enviar o modelo." }, 500);
  }
});
