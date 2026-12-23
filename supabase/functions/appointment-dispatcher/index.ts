// Lembrete e falta das reuniões. Roda pelo agendamento do banco.
//
//  1. Lembrete: a reunião que começa em até `reminder_minutes_before` avisa o contato, pelo
//     WhatsApp da empresa ou, sem WhatsApp, por e-mail. Marcada já dentro desse prazo, só
//     avisa perto da hora: "passando para lembrar" no minuto seguinte não lembra nada.
//  2. Falta: a reunião que terminou há mais de `no_show_after_minutes` e que ninguém marcou
//     como realizada vira "não compareceu", e o contato recebe o convite para remarcar. O
//     aviso ao responsável e a automação saem pelo gatilho da tabela.
//
// Segurança: só o cron, ou outra function do projeto, chama (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { carregarPolitica, formatarQuando, type PoliticaAgenda } from "../_shared/agenda.ts";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { enviarEmail } from "../_shared/email.ts";
import { textoEmHtml } from "../_shared/html.ts";
import { chamadaInterna, cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { telefoneParaEnvio } from "../_shared/telefone.ts";
import { preencher, valoresDosRegistros } from "../_shared/textoComVariaveis.ts";
import { enviarWhatsappOrg } from "../_shared/whatsappOrg.ts";

const LOTE = 100;
const MAX_TENTATIVAS = 3;
const MINUTO = 60_000;
const DIA = 1440 * MINUTO;
/** Quando lembrar quem marcou em cima da hora. */
const PERTO = 120 * MINUTO;
/** Para cada parte: uma não pode deixar a outra sem tempo. */
const RITMO = { tempoMs: 50_000 };
const COLUNAS = "id, org_id, title, starts_at, ends_at, timezone, metadata, created_at, contacts(first_name, last_name, whatsapp_phone, phone, email)";

interface Reuniao {
  id: string;
  org_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  metadata: Record<string, unknown>;
  created_at: string;
  contacts: { first_name: string; last_name: string | null; whatsapp_phone: string | null; phone: string | null; email: string | null } | null;
}

interface Aviso {
  ok: boolean;
  canal: "whatsapp" | "email" | "nenhum";
  motivo?: string;
  incerto?: boolean;
}

async function avisarContato(admin: SupabaseClient, r: Reuniao, modelo: string, templateNome: string | null, assunto: string): Promise<Aviso> {
  const texto = preencher(modelo, {
    ...valoresDosRegistros({ contact: r.contacts }),
    "appointment.title": r.title, "appointment.when": formatarQuando(new Date(r.starts_at), r.timezone),
  });
  const numero = telefoneParaEnvio(r.contacts?.whatsapp_phone) ?? telefoneParaEnvio(r.contacts?.phone);
  const email = r.contacts?.email;
  if (numero) {
    const envio = await enviarWhatsappOrg(admin, r.org_id, numero, texto, templateNome, { naConversa: true });
    if (envio.ok || envio.incerto || !email) return { ok: envio.ok, canal: "whatsapp", motivo: envio.motivo, incerto: envio.incerto };
  }
  if (!email) return { ok: false, canal: "nenhum", motivo: "O contato está sem WhatsApp e sem e-mail." };
  // O texto leva o nome do contato e o título da reunião: escapado no HTML.
  const envio = await enviarEmail(admin, { orgId: r.org_id, to: email, subject: assunto, text: texto, html: textoEmHtml(texto) });
  return { ok: envio.ok, canal: "email", motivo: envio.motivo, incerto: envio.incerto };
}

/** A política de cada empresa é lida uma vez por rodada. */
function lerPoliticas(admin: SupabaseClient) {
  const lidas = new Map<string, Promise<PoliticaAgenda>>();
  return (orgId: string) => {
    const politica = lidas.get(orgId) ?? carregarPolitica(admin, orgId);
    lidas.set(orgId, politica);
    return politica;
  };
}

/** A partir de quando o lembrete sai. null: marcada tão em cima que não há o que lembrar. */
function horaDoLembrete(r: Reuniao, prazo: number): number | null {
  const comeca = Date.parse(r.starts_at);
  // O banco anota quando o horário mudou (gatilho reuniao_remarcada).
  const marcada = Date.parse(String(r.metadata.remarcada_em ?? r.created_at));
  const [normal, perto] = [comeca - prazo, comeca - Math.min(prazo, PERTO)];
  if (marcada <= normal) return normal;
  return marcada < perto ? perto : null;
}

/** Reuniões marcadas ou confirmadas, na ordem do horário. */
const reunioesDePe = (admin: SupabaseClient) =>
  admin.from("appointments").select(COLUNAS).in("status", ["scheduled", "confirmed"]).order("starts_at").limit(LOTE);

async function lembretes(admin: SupabaseClient, politicaDe: (orgId: string) => Promise<PoliticaAgenda>): Promise<number> {
  const agora = Date.now();
  const { data, error } = await reunioesDePe(admin).is("reminder_sent_at", null)
    .gt("starts_at", new Date(agora).toISOString()).lt("starts_at", new Date(agora + 7 * DIA).toISOString());
  if (error) throw new Error(`lembretes não lidos: ${error.message}`);
  let enviados = 0;
  await porGrupo(data as unknown as Reuniao[], (r) => r.org_id, async (r) => {
    const politica = await politicaDe(r.org_id);
    if (politica.reminder_minutes_before <= 0) return;
    const quando = horaDoLembrete(r, politica.reminder_minutes_before * MINUTO);
    if (quando === null || agora < quando) return;
    // Marca antes de enviar: duas rodadas ao mesmo tempo não lembram duas vezes.
    const { data: reservada } = await admin.from("appointments").update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", r.id).is("reminder_sent_at", null).select("id").maybeSingle();
    if (!reservada) return;
    const aviso = await avisarContato(admin, r, politica.reminder_text, politica.reminder_template_name, `Lembrete: ${r.title}`);
    if (aviso.ok) enviados++;
    const tentativas = ((r.metadata.reminder as { attempts?: number } | undefined)?.attempts ?? 0) + 1;
    const tentarDeNovo = !aviso.ok && !aviso.incerto && aviso.canal !== "nenhum" && tentativas < MAX_TENTATIVAS;
    await admin.from("appointments").update({
      ...(tentarDeNovo ? { reminder_sent_at: null } : {}),
      metadata: { ...r.metadata, reminder: { ok: aviso.ok, canal: aviso.canal, motivo: aviso.motivo ?? null, at: new Date().toISOString(), attempts: tentativas } },
    }).eq("id", r.id);
  }, RITMO);
  return enviados;
}

async function faltas(admin: SupabaseClient, politicaDe: (orgId: string) => Promise<PoliticaAgenda>): Promise<number> {
  const agora = Date.now();
  // Conta do fim: contada do começo, a reunião virava falta com as duas pessoas nela.
  const { data, error } = await reunioesDePe(admin).is("no_show_marked_at", null)
    .lt("ends_at", new Date(agora).toISOString()).gt("ends_at", new Date(agora - 2 * DIA).toISOString());
  if (error) throw new Error(`faltas não lidas: ${error.message}`);
  let marcadas = 0;
  await porGrupo(data as unknown as Reuniao[], (r) => r.org_id, async (r) => {
    const politica = await politicaDe(r.org_id);
    if (agora - new Date(r.ends_at).getTime() < politica.no_show_after_minutes * MINUTO) return;
    const { data: marcada, error: naoMarcou } = await admin.from("appointments")
      .update({ status: "no_show", no_show_marked_at: new Date().toISOString() })
      .eq("id", r.id).in("status", ["scheduled", "confirmed"]).select("id").maybeSingle();
    if (naoMarcou) throw new Error(naoMarcou.message);
    if (!marcada) return;
    marcadas++;
    const aviso = await avisarContato(admin, r, politica.no_show_text, politica.reminder_template_name, `Sobre a reunião ${r.title}`);
    if (!aviso.ok) console.error(`[appointment-dispatcher] convite para remarcar ${r.id} não saiu: ${aviso.motivo}`);
  }, RITMO);
  return marcadas;
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!chamadaInterna(req) && !(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const politicaDe = lerPoliticas(admin);
    const enviados = await lembretes(admin, politicaDe);
    return Response.json({ ok: true, lembretes: enviados, faltas: await faltas(admin, politicaDe) });
  } catch (e) {
    console.error("[appointment-dispatcher]", e instanceof Error ? e.message : e);
    return Response.json({ error: "Os avisos de reunião não rodaram. Tente de novo." }, { status: 500 });
  }
});
