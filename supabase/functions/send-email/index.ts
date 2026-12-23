// Envio de e-mail pelo usuário logado (resposta no inbox, e-mail avulso da ficha).
//
// O provedor vem de Configurações > E-mail (`_shared/email.ts`): Resend como
// e-mail da empresa ou Gmail do próprio usuário. A resposta de uma conversa do
// Gmail sai sempre por ele. O registro em `emails` fica a cargo do módulo
// compartilhado.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { enviarEmail } from "../_shared/email.ts";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { enxerga, FORA_DA_CARTEIRA } from "../_shared/carteira.ts";
import { TETOS, dentroDosTetos, reservarNoBanco } from "../_shared/limite.ts";
import { validarEmailAvulso } from "../_shared/validarEmail.ts";
import { contatoPorEmail } from "../_shared/contatoPorEmail.ts";
import { servir } from "../_shared/distribuicao.ts";
import { corpoDoEmail } from "../_shared/html.ts";
import { preencher, valoresDosRegistros } from "../_shared/textoComVariaveis.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O registro e o que as variáveis de um modelo ({{contact.first_name}}) usam dele. */
const COLUNAS = {
  contacts: "id, first_name, last_name, email, title, phone, whatsapp_phone, company:companies(name)",
  deals: "id, title",
};

type Registro = Record<string, unknown> & { id: string; email: string | null; company?: { name: string | null } | null };

/**
 * O id só é gravado em `emails` se for da org da sessão: senão a linha da
 * empresa A ficaria ligada ao contato (ou negócio) da empresa B. Fora da org,
 * inválido ou erro na leitura: null (o e-mail sai, só sem o vínculo).
 */
async function registroDaOrg(
  admin: SupabaseClient,
  tabela: "contacts" | "deals",
  id: unknown,
  orgId: string,
): Promise<Registro | null> {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const { data, error } = await admin.from(tabela).select(COLUNAS[tabela]).eq("id", id).eq("org_id", orgId).maybeSingle();
  if (error) console.warn(`[send-email] ${tabela} não conferido (código ${error.code ?? "sem código"}); grava sem o vínculo`);
  return data as unknown as Registro | null;
}

/** Quem só digitou o endereço: o e-mail entra no histórico do contato que tem ele. */
async function donoDoEndereco(admin: SupabaseClient, orgId: string, email: string): Promise<Registro | null> {
  try {
    return await contatoPorEmail<Registro>(admin, orgId, email, COLUNAS.contacts);
  } catch (e) {
    console.warn(`[send-email] ${e instanceof Error ? e.message : e}; grava sem o vínculo`);
    return null;
  }
}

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

    const corpo = await req.json().catch(() => null);
    const pedido = corpo && typeof corpo === "object" ? corpo as Record<string, unknown> : {};
    // Um destinatário só, assunto sem quebra de linha e HTML com teto (achados EDGE-CANAIS-2 e -6).
    const valido = validarEmailAvulso(pedido);
    if (!valido.ok) return json({ error: valido.erro }, 400);
    const { contact_id, deal_id, thread_id } = pedido;

    // Teto de envios por pessoa, depois de validar: pedido inválido não gasta vaga.
    const teto = await dentroDosTetos([TETOS.envioMinuto(orgId, userId), TETOS.envioHora(orgId, userId)], reservarNoBanco(admin));
    if (!teto.ok) return json({ error: teto.erro }, teto.status);

    const [escolhido, negocio] = await Promise.all([
      registroDaOrg(admin, "contacts", contact_id, orgId),
      registroDaOrg(admin, "deals", deal_id, orgId),
    ]);
    let contato = escolhido ?? await donoDoEndereco(admin, orgId, valido.email.to);
    // O e-mail entra no histórico do cliente: só quem o enxerga escreve nele.
    if (contato && !(await enxerga(req, sessao.usuario, "contacts", contato.id))) {
      if (escolhido) return json({ error: FORA_DA_CARTEIRA.contacts }, 403);
      // A pessoa só digitou o endereço: o e-mail sai, sem entrar no histórico nem usar os dados dele.
      contato = null;
    }
    if (negocio && !(await enxerga(req, sessao.usuario, "deals", negocio.id))) {
      return json({ error: FORA_DA_CARTEIRA.deals }, 403);
    }

    const valores = valoresDosRegistros({ contact: contato, company: contato?.company, deal: negocio });
    const resultado = await enviarEmail(admin, {
      orgId,
      to: valido.email.to,
      // Só variáveis no assunto e contato sem nome deixariam o e-mail sem assunto.
      subject: preencher(valido.email.subject, valores).trim() || "Sem assunto",
      html: preencher(corpoDoEmail(valido.email.html), valores, { html: true }),
      contactId: contato?.id ?? null,
      dealId: negocio?.id ?? null,
      userId,
      threadId: typeof thread_id === "string" ? thread_id : null,
    });
    if (!resultado.ok) return json({ error: resultado.motivo ?? "Falha no envio" }, 400);

    return json({ ok: true, provider: resultado.provider, thread_id: resultado.threadId ?? null });
  } catch (err) {
    // O detalhe fica no log; a tela recebe uma frase fixa.
    console.error("[send-email]", err instanceof Error ? err.message : err);
    return json({ error: "Não foi possível enviar o e-mail agora." }, 500);
  }
});
