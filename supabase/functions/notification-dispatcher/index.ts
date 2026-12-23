// Avisos à equipe por e-mail e por WhatsApp. Roda pelo agendamento do banco.
//
// `create_notification` (SQL) põe na fila quem quer receber por esse canal. O e-mail sai
// pelo provedor da empresa e o WhatsApp, pelo número dela, para o telefone que a própria
// pessoa cadastrou. O texto vem do modelo da empresa ou, sem ele, do padrão em SQL.
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { enviarEmail } from "../_shared/email.ts";
import { enderecoDoApp } from "../_shared/enderecoApp.ts";
import { rotaDoAviso } from "../_shared/rotaDoAviso.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { telefoneParaEnvio } from "../_shared/telefone.ts";
import { preencher } from "../_shared/textoComVariaveis.ts";
import { enviarWhatsappOrg } from "../_shared/whatsappOrg.ts";

const LOTE = 100;
/** Espera depois de cada tentativa, em minutos. Depois da última, o aviso fica como não entregue. */
const ESPERAS_MIN = [1, 5, 30];

interface Entrega {
  id: string;
  org_id: string;
  user_id: string;
  channel: "email" | "whatsapp";
  attempts: number;
  notification: { type: string; title: string; body: string | null; entity_type: string | null; entity_id: string | null } | null;
}

interface Modelo {
  email_subject: string;
  email_html: string;
  whatsapp_text: string;
  whatsapp_template_name: string | null;
}

async function lerModelo(admin: SupabaseClient, orgId: string, evento: string): Promise<Modelo> {
  const { data: proprio } = await admin.from("notification_templates")
    .select("email_subject, email_html, whatsapp_text, whatsapp_template_name").eq("org_id", orgId).eq("event_type", evento).maybeSingle();
  if (proprio) return proprio as Modelo;
  const { data: padrao } = await admin.rpc("notification_template_padrao", { p_event: evento });
  const p = (Array.isArray(padrao) ? padrao[0] : padrao) as Partial<Modelo> | null;
  return {
    email_subject: p?.email_subject ?? "{{title}}",
    email_html: p?.email_html ?? "<p>{{body}}</p>",
    whatsapp_text: p?.whatsapp_text ?? "{{title}}: {{body}}",
    whatsapp_template_name: null,
  };
}

/** Manda o aviso. Devolve por que não saiu, ou null. */
async function enviar(admin: SupabaseClient, entrega: Entrega, endereco: string): Promise<string | null> {
  const aviso = entrega.notification;
  if (!aviso) return "O aviso foi apagado.";
  const [{ data: pessoa }, modelo] = await Promise.all([
    admin.from("profiles").select("full_name, email, phone").eq("id", entrega.user_id).maybeSingle(),
    lerModelo(admin, entrega.org_id, aviso.type),
  ]);
  const link = `${endereco}${rotaDoAviso(aviso.entity_type, aviso.entity_id) ?? "/"}`;
  const valores = { title: aviso.title, body: aviso.body, "user.first_name": pessoa?.full_name?.trim().split(/\s+/)[0], link };

  if (entrega.channel === "email") {
    if (!pessoa?.email) return "A pessoa está sem e-mail.";
    const envio = await enviarEmail(admin, {
      orgId: entrega.org_id, to: pessoa.email, chaveUnica: `aviso-${entrega.id}`,
      subject: preencher(modelo.email_subject, valores), html: preencher(modelo.email_html, valores, { html: true }),
      text: [aviso.title, aviso.body, link].filter(Boolean).join("\n"),
    });
    return envio.ok ? null : envio.motivo ?? "O e-mail não saiu.";
  }

  const numero = telefoneParaEnvio(pessoa?.phone);
  if (!numero) return "A pessoa está sem telefone em Configurações > Seu perfil.";
  const envio = await enviarWhatsappOrg(admin, entrega.org_id, numero, preencher(modelo.whatsapp_text, valores), modelo.whatsapp_template_name);
  return envio.ok ? null : envio.motivo ?? "O WhatsApp não aceitou o envio.";
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    // Da lista APP_ORIGENS_PERMITIDAS ou o gravado por um administrador ativo, nunca o que
    // um visitante mandou.
    const endereco = await enderecoDoApp(admin, Deno.env.get("APP_ORIGENS_PERMITIDAS"));
    const { data, error } = await admin.from("notification_deliveries")
      .select("id, org_id, user_id, channel, attempts, notification:notifications(type, title, body, entity_type, entity_id)")
      .eq("status", "pending").lte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true }).limit(LOTE);
    if (error) throw new Error(`avisos não lidos: ${error.message}`);

    const placar = { sent: 0, retry: 0, failed: 0 };
    await porGrupo(data as unknown as Entrega[], (e) => `${e.org_id}|${e.channel}`, async (e) => {
      const tentativa = e.attempts + 1;
      const espera = ESPERAS_MIN[tentativa - 1];
      // Conta a tentativa e marca a próxima antes de enviar: outra rodada não pega o mesmo aviso.
      const { data: reservada } = await admin.from("notification_deliveries")
        .update({ attempts: tentativa, scheduled_at: new Date(Date.now() + (espera ?? 30) * 60_000).toISOString() })
        .eq("id", e.id).eq("status", "pending").eq("attempts", e.attempts).select("id").maybeSingle();
      if (!reservada) return;
      const motivo = await enviar(admin, e, endereco).catch((erro) => (erro instanceof Error ? erro.message : String(erro)));
      const status = !motivo ? "sent" : espera ? "pending" : "failed";
      placar[status === "pending" ? "retry" : status]++;
      await admin.from("notification_deliveries")
        .update({ status, last_error: motivo, ...(motivo ? {} : { sent_at: new Date().toISOString() }) }).eq("id", e.id);
    });
    return Response.json({ ok: true, ...placar });
  } catch (e) {
    console.error("[notification-dispatcher]", e instanceof Error ? e.message : e);
    return Response.json({ error: "Os avisos não saíram. Tente de novo." }, { status: 500 });
  }
});
