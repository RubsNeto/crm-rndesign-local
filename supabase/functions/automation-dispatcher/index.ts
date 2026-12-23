// Dispatcher genérico de automações.
//
// Processa a fila em public.automation_logs (status='queued'), enfileirada pelos
// triggers de banco (migration 20260722100003_automation_queue.sql) e pela função
// submit-capture-form. Para cada log: reivindica de forma atômica, carrega a
// automação, avalia as condições contra o trigger_data e executa as ações.
//
// Não é acionado por usuário: roda pelo cron `automation-dispatch` (a cada minuto,
// migration 20260914100000) com o segredo interno. Usa service-role, mas SEMPRE
// escopa por org_id do log — nunca confia em dado de fora do org.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { enviarEmail } from "../_shared/email.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { moverNegocio } from "../_shared/negocio.ts";
import { carregarConta, contaParaAbordagem, type ContaCanal } from "../_shared/canal.ts";
import { obterOuCriarConversa, quemAtende } from "../_shared/conversa.ts";
import { servir } from "../_shared/distribuicao.ts";
import { telefoneParaEnvio } from "../_shared/telefone.ts";
import { prazoEmDias } from "../_shared/data.ts";
import { preencher, valoresDosRegistros } from "../_shared/textoComVariaveis.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
type Json = Record<string, unknown>;

const BATCH_LIMIT = 50;

interface Condition {
  field: string;
  op: "eq" | "neq" | "contains";
  value: string;
}
interface Action {
  type: string;
  params: Record<string, string>;
}
/** O histórico da tela mostra `msg` como está: frase em português, sem o texto cru do banco. */
interface ActionResult {
  type: string;
  ok: boolean;
  msg?: string;
  /** Não fez nada de propósito (repetição, contato de demonstração). */
  pulada?: boolean;
}

/** O negócio que a mesma automação acabou de mover não anda de novo por ela antes disso. */
const ESPERA_PARA_MOVER_MS = 10 * 60_000;
/** A mesma mensagem não vai duas vezes para a mesma conversa antes disso. */
const ESPERA_DA_MENSAGEM_MS = 60 * 60_000;
/** A execução que passou disto sem desfecho morreu no meio. Não repete sozinha: parte das ações já pode ter saído. */
const TRAVADA_MS = 10 * 60_000;

/** O texto cru do banco fica no log da function; o histórico leva a frase. */
function falhou(type: string, msg: string, error: { message: string }): ActionResult {
  console.error(`[automacao] ${type}: ${error.message}`);
  return { type, ok: false, msg };
}

/** Avalia UMA condição contra o trigger_data (comparação como string). */
function evalCondition(cond: Condition, data: Json): boolean {
  const raw = data[cond.field];
  const actual = raw === undefined || raw === null ? "" : String(raw);
  const expected = cond.value ?? "";
  switch (cond.op) {
    case "eq":
      return actual === expected;
    case "neq":
      return actual !== expected;
    case "contains":
      return actual.toLowerCase().includes(expected.toLowerCase());
    default:
      return false;
  }
}

/** Todas as condições devem passar (AND). Array vazio/ausente = passa. */
function conditionsPass(conditions: unknown, data: Json): boolean {
  if (!Array.isArray(conditions) || conditions.length === 0) return true;
  return conditions.every((c) => {
    if (!c || typeof c !== "object") return true;
    const cond = c as Condition;
    if (typeof cond.field !== "string" || typeof cond.op !== "string") return true;
    return evalCondition(cond, data);
  });
}

/**
 * Resolve o contato e o deal envolvidos no evento, a partir do trigger_data e do
 * tipo de gatilho. Retorna ids (podem ser nulos) para as ações usarem.
 */
async function resolveEntities(
  admin: Admin,
  orgId: string,
  triggerType: string,
  data: Json,
): Promise<{ contactId: string | null; dealId: string | null }> {
  let contactId: string | null = null;
  let dealId: string | null = null;

  switch (triggerType) {
    case "contact_created":
      contactId = (data.id as string) ?? null;
      break;
    case "deal_stage_changed":
    case "deal_won":
    case "deal_lost":
      dealId = (data.id as string) ?? null;
      contactId = (data.contact_id as string) ?? null;
      break;
    case "tag_added":
      contactId = (data.contact_id as string) ?? null;
      break;
    case "form_submitted":
    case "appointment_scheduled":
    case "appointment_no_show":
      contactId = (data.contact_id as string) ?? null;
      dealId = (data.deal_id as string) ?? null;
      break;
    case "message_received": {
      const convId = (data.conversation_id as string) ?? null;
      if (convId) {
        const { data: conv } = await admin
          .from("conversations")
          .select("contact_id")
          .eq("id", convId)
          .eq("org_id", orgId)
          .maybeSingle();
        contactId = conv?.contact_id ?? null;
      }
      break;
    }
    default:
      contactId = (data.contact_id as string) ?? null;
      dealId = (data.deal_id as string) ?? null;
  }
  return { contactId, dealId };
}

// ---------------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------------

const NADA_ENVIADO = "contato de demonstração ou juntado a outro: nada enviado";

async function actSendEmail(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null; dealId: string | null; data: Json },
): Promise<ActionResult> {
  const templateId = params.template_id;
  if (!templateId) return { type: "send_email", ok: false, msg: "escolha o modelo de e-mail na automação" };

  // Template (escopo do org).
  const { data: tpl } = await admin
    .from("email_templates")
    .select("subject, body_html")
    .eq("id", templateId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!tpl) return { type: "send_email", ok: false, msg: "o modelo de e-mail desta ação não existe mais" };

  // Contexto do contato/deal/empresa para renderizar as variáveis.
  let contact: Json | null = null;
  let deal: Json | null = null;
  let company: Json | null = null;
  if (ctx.contactId) {
    const { data: c } = await admin
      .from("contacts")
      .select("id, first_name, last_name, email, title, company_id, org_id, is_demo, merged_into_id")
      .eq("id", ctx.contactId)
      .eq("org_id", orgId)
      .maybeSingle();
    // O e-mail do contato de demonstração é inventado, mas o domínio pode existir.
    if (c?.is_demo || c?.merged_into_id) return { type: "send_email", ok: true, pulada: true, msg: NADA_ENVIADO };
    contact = c ?? null;
    if (c?.company_id) {
      const { data: co } = await admin
        .from("companies")
        .select("name")
        .eq("id", c.company_id)
        .eq("org_id", orgId)
        .maybeSingle();
      company = co ?? null;
    }
  }
  if (ctx.dealId) {
    const { data: d } = await admin
      .from("deals")
      .select("title")
      .eq("id", ctx.dealId)
      .eq("org_id", orgId)
      .maybeSingle();
    deal = d ?? null;
  }

  const to = (contact?.email as string) ?? (ctx.data.email as string) ?? "";
  if (!to) return { type: "send_email", ok: false, msg: "o contato não tem e-mail" };

  const valores = valoresDosRegistros({ contact, deal, company });
  const resultado = await enviarEmail(admin, {
    orgId,
    to,
    subject: preencher(String(tpl.subject ?? ""), valores),
    html: preencher(String(tpl.body_html ?? ""), valores, { html: true }),
    contactId: ctx.contactId,
    dealId: ctx.dealId,
  });
  if (!resultado.ok) return { type: "send_email", ok: false, msg: resultado.motivo ?? "o e-mail não saiu" };
  return { type: "send_email", ok: true };
}

/** Quem responde pelo evento: o dono do negócio, senão o do contato. Sem dono, ninguém. */
async function donoDoEvento(
  admin: Admin,
  orgId: string,
  ctx: { contactId: string | null; dealId: string | null },
): Promise<{ id: string; doNegocio: boolean } | null> {
  for (const [tabela, id] of [["deals", ctx.dealId], ["contacts", ctx.contactId]] as const) {
    if (!id) continue;
    const { data } = await admin.from(tabela).select("owner_id").eq("id", id).eq("org_id", orgId).maybeSingle();
    if (data?.owner_id) return { id: data.owner_id as string, doNegocio: tabela === "deals" };
  }
  return null;
}

async function actCreateActivity(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null; dealId: string | null },
): Promise<ActionResult> {
  const title = params.title;
  if (!title) return { type: "create_activity", ok: false, msg: "a tarefa está sem título" };
  // Sem dono e sem prazo, a tarefa não aparecia no "Seu dia" de ninguém e não avisava.
  const dono = await donoDoEvento(admin, orgId, ctx);
  const { error } = await admin.from("activities").insert({
    org_id: orgId,
    title,
    type: "task", // enum activity_type: 'task' (atividade gerada pela automação).
    contact_id: ctx.contactId,
    deal_id: ctx.dealId,
    user_id: dono?.id ?? null,
    due_date: prazoEmDias(params.due_days),
  });
  if (error) return falhou("create_activity", "não foi possível criar a tarefa", error);
  return { type: "create_activity", ok: true };
}

/**
 * Duas automações de "Negócio mudou de etapa" podem jogar o negócio de uma etapa para a outra a
 * cada minuto, sem fim. Cada uma move o mesmo negócio uma vez a cada 10 minutos, e a volta para
 * aí. As ações seguintes da cadeia (e-mail, tarefa, tag) continuam rodando.
 */
async function acabouDeMover(admin: Admin, automationId: string, dealId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("automation_logs")
    .select("id, result")
    .eq("automation_id", automationId)
    .eq("trigger_data->>id", dealId)
    .gte("ran_at", new Date(Date.now() - ESPERA_PARA_MOVER_MS).toISOString());
  // Sem a resposta do banco, move: a próxima volta confere de novo.
  if (error) console.error(`[automacao] histórico não lido (${automationId}): ${error.message}`);
  return ((data ?? []) as { result: { actions?: ActionResult[] } | null }[])
    .some((l) => (l.result?.actions ?? []).some((a) => a.type === "move_deal" && a.ok && !a.pulada));
}

async function actMoveDeal(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { dealId: string | null; automationName: string; automationId: string },
): Promise<ActionResult> {
  const stageId = params.stage_id;
  if (!stageId) return { type: "move_deal", ok: false, msg: "escolha a etapa na automação" };
  if (!ctx.dealId) return { type: "move_deal", ok: false, msg: "este evento não tem negócio para mover" };
  // A etapa precisa ser do org: a RPC confere org da etapa x org do negócio,
  // mas checar aqui devolve uma mensagem que diz o que aconteceu.
  const { data: stage } = await admin
    .from("pipeline_stages").select("id").eq("id", stageId).eq("org_id", orgId).maybeSingle();
  if (!stage) return { type: "move_deal", ok: false, msg: "a etapa desta ação não existe mais" };
  if (await acabouDeMover(admin, ctx.automationId, ctx.dealId)) {
    return { type: "move_deal", ok: true, pulada: true, msg: "esta automação já moveu este negócio há menos de 10 minutos" };
  }
  // Passa pela RPC para o histórico registrar "por automação" com o nome dela.
  const moveu = await moverNegocio(admin, ctx.dealId, stageId, "automacao", `Automação "${ctx.automationName}"`);
  if (!moveu) return { type: "move_deal", ok: false, msg: "o negócio não está em aberto ou a etapa é de outro funil" };
  return { type: "move_deal", ok: true };
}

/**
 * Abordagem ativa: a IA escreve e manda a primeira mensagem de WhatsApp para o
 * contato do evento. O trabalho fica na function ai-outreach (canal, template,
 * horário, conversa, histórico); aqui só se chama com o segredo interno.
 */
async function actAiOutreach(
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null; dealId: string | null; automationName: string },
): Promise<ActionResult> {
  if (!ctx.contactId) return { type: "ai_outreach", ok: false, msg: "este evento não tem contato para abordar" };
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resp = await fetch(`${url}/functions/v1/ai-outreach`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
    body: JSON.stringify({
      org_id: orgId,
      contact_id: ctx.contactId,
      deal_id: ctx.dealId,
      instruction: params.instruction ?? "",
      channel_account_id: params.channel_account_id || undefined,
      origem: `Automação "${ctx.automationName}"`,
    }),
  });
  const corpo = await resp.json().catch(() => ({}));
  if (!resp.ok) return { type: "ai_outreach", ok: false, msg: corpo?.error ?? `a abordagem não saiu (HTTP ${resp.status})` };
  if (corpo?.skipped) return { type: "ai_outreach", ok: true, pulada: true, msg: String(corpo.skipped) };
  return { type: "ai_outreach", ok: true, msg: corpo?.scheduled_at ? `agendada para ${quandoSai(corpo.scheduled_at)}` : undefined };
}

const quandoSai = (instante: string) =>
  new Date(instante).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Número pelo qual a ação envia: o escolhido na tela ("Pelo número") ou, sem
 * escolha, a regra geral (papel ativo, Evolution > Meta > Zernio). Um número
 * passivo nunca inicia conversa, nem quando apontado à mão.
 */
async function contaDeEnvio(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
): Promise<{ conta: ContaCanal } | { erro: string }> {
  const pedido = (params.channel_account_id ?? "").trim();
  if (pedido) {
    const conta = await carregarConta(admin, pedido, orgId);
    if (!conta) return { erro: "o número escolhido na automação não existe mais ou está desligado" };
    if (conta.channel !== "whatsapp") return { erro: `a conta "${conta.label}" não é de WhatsApp` };
    if (conta.role === "passivo") return { erro: `o número "${conta.label}" tem papel passivo e não inicia conversa` };
    return { conta };
  }
  const conta = await contaParaAbordagem(admin, orgId);
  if (!conta) return { erro: "nenhum número de WhatsApp com papel ativo para enviar" };
  return { conta };
}

/**
 * Mensagem de WhatsApp escrita na automação, pelo número escolhido. É assim que
 * um fluxo "aborda por um número e continua por outro": cada ação aponta o seu.
 *
 * O texto entra na fila de envio agendado com data = agora e sai no próximo
 * ciclo do scheduled-message-dispatcher, pela conta da conversa: registro na
 * linha do tempo e falha de provedor seguem o caminho que já existe. A conversa
 * fica com a IA, se ela atende neste número: quando o contato responder, ela continua.
 */
async function actSendWhatsapp(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null; dealId: string | null },
): Promise<ActionResult> {
  const tipo = "send_whatsapp";
  if (!ctx.contactId) return { type: tipo, ok: false, msg: "este evento não tem contato para enviar" };
  const modelo = (params.message ?? "").trim();
  if (!modelo) return { type: tipo, ok: false, msg: "a mensagem está vazia" };

  const { data: contact } = await admin
    .from("contacts")
    .select("id, first_name, last_name, phone, whatsapp_phone, is_demo, merged_into_id, company:companies(name)")
    .eq("id", ctx.contactId).eq("org_id", orgId).maybeSingle();
  if (!contact) return { type: tipo, ok: false, msg: "contato não encontrado" };
  if (contact.is_demo || contact.merged_into_id) return { type: tipo, ok: true, pulada: true, msg: NADA_ENVIADO };
  const telefone = telefoneParaEnvio(contact.whatsapp_phone) ?? telefoneParaEnvio(contact.phone);
  if (!telefone) return { type: tipo, ok: false, msg: "o contato não tem telefone de WhatsApp" };

  const escolha = await contaDeEnvio(admin, orgId, params);
  if ("erro" in escolha) return { type: tipo, ok: false, msg: escolha.erro };
  const conta = escolha.conta;

  const { company, ...pessoa } = contact;
  const valores = valoresDosRegistros({ contact: pessoa, company: company as { name?: string } | null });
  const texto = preencher(modelo, valores).trim();
  if (!texto) return { type: tipo, ok: false, msg: "a mensagem ficou vazia depois das variáveis" };

  // Sem isso a resposta do contato criaria um segundo contato pelo webhook.
  if (!contact.whatsapp_phone) {
    await admin.from("contacts").update({ whatsapp_phone: telefone }).eq("id", contact.id).is("whatsapp_phone", null);
  }
  const conversa = await obterOuCriarConversa(
    admin,
    { org_id: orgId, phone_number: telefone, channel: "whatsapp", channel_account_id: conta.id, provider: conta.provider },
    async () => {
      const { data: assignedTo } = await admin.rpc("pick_agent_for_channel", { p_org: orgId, p_channel: "whatsapp" });
      return {
        contact_id: contact.id, deal_id: ctx.dealId, provider: conta.provider, channel: "whatsapp",
        channel_contact_name: valores.nome_completo || null, status: await quemAtende(admin, orgId, conta.id), assigned_to: assignedTo ?? null, unread_count: 0,
      };
    },
  );
  if (!conversa) return { type: tipo, ok: false, msg: "não foi possível abrir a conversa" };
  // Conversa encerrada volta a ficar ativa: o envio agendado recusa conversa
  // fechada, e a mensagem sairia por outro número ou falharia.
  if (conversa.status === "closed") {
    const { error: erroReabrir } = await admin.from("conversations")
      .update({ status: await quemAtende(admin, orgId, conta.id), updated_at: new Date().toISOString() }).eq("id", conversa.id);
    if (erroReabrir) return falhou(tipo, "não foi possível reabrir a conversa", erroReabrir);
  }
  // O mesmo texto na fila (retry do cron, evento duplicado) ou já enviado na última hora não
  // entra de novo: do outro lado pode haver outra resposta automática, e as duas não parariam mais.
  const { data: iguais, error: erroIguais } = await admin.from("scheduled_messages").select("status, scheduled_at")
    .eq("conversation_id", conversa.id).eq("message", texto).in("status", ["pending", "sending", "sent"])
    .order("scheduled_at", { ascending: false }).limit(20);
  if (erroIguais) return falhou(tipo, "não foi possível conferir as mensagens já enviadas", erroIguais);
  const lista = (iguais ?? []) as { status: string; scheduled_at: string }[];
  if (lista.some((m) => m.status !== "sent")) return { type: tipo, ok: true, pulada: true, msg: "a mesma mensagem já está na fila desta conversa" };
  if (lista.some((m) => Date.now() - Date.parse(m.scheduled_at) < ESPERA_DA_MENSAGEM_MS)) {
    return { type: tipo, ok: true, pulada: true, msg: "a mesma mensagem já foi para este contato há menos de 1 hora" };
  }

  const { error } = await admin.from("scheduled_messages").insert({
    org_id: orgId, contact_id: contact.id, conversation_id: conversa.id, deal_id: ctx.dealId,
    message: texto, channel: "whatsapp", scheduled_at: new Date().toISOString(), status: "pending",
  });
  if (error) return falhou(tipo, "não foi possível pôr a mensagem na fila de envio", error);
  return { type: tipo, ok: true, msg: `sai em até 1 minuto pelo número "${conta.label}"` };
}

async function actAddTag(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null },
): Promise<ActionResult> {
  const tagId = params.tag_id;
  if (!tagId) return { type: "add_tag", ok: false, msg: "escolha a tag na automação" };

  // A tag pertence ao org.
  const { data: tag } = await admin
    .from("tags")
    .select("id")
    .eq("id", tagId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!tag) return { type: "add_tag", ok: false, msg: "a tag desta ação não existe mais" };

  // Também no evento de negócio a tag vai no contato: a do negócio nenhuma tela mostra.
  if (!ctx.contactId) return { type: "add_tag", ok: false, msg: "este evento não tem contato para receber a tag" };
  const { data: existing } = await admin
    .from("contact_tags")
    .select("tag_id")
    .eq("contact_id", ctx.contactId)
    .eq("tag_id", tagId)
    .maybeSingle();
  if (existing) return { type: "add_tag", ok: true };
  const { error } = await admin
    .from("contact_tags")
    .insert({ contact_id: ctx.contactId, tag_id: tagId });
  if (error) return falhou("add_tag", "não foi possível adicionar a tag", error);
  return { type: "add_tag", ok: true };
}

async function actNotifyAgent(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null; dealId: string | null },
): Promise<ActionResult> {
  const message = params.message;
  if (!message) return { type: "notify_agent", ok: false, msg: "a mensagem da notificação está vazia" };

  // Sem dono, o aviso vai aos administradores.
  const dono = await donoDoEvento(admin, orgId, ctx);
  const entityType = dono?.doNegocio ? "deal" : "contact";
  const entityId = dono?.doNegocio ? ctx.dealId : ctx.contactId;

  if (dono) {
    const { error } = await admin.rpc("create_notification", {
      p_org: orgId,
      p_user: dono.id,
      p_event_type: "automacao",
      p_title: message,
      p_body: null,
      p_entity_type: entityType,
      p_entity_id: entityId,
    });
    if (error) return falhou("notify_agent", "não foi possível criar a notificação", error);
    return { type: "notify_agent", ok: true };
  }

  const { error } = await admin.rpc("notify_org_admins", {
    p_org: orgId,
    p_event_type: "automacao",
    p_title: message,
    p_body: null,
    p_entity_type: entityType,
    p_entity_id: entityId,
  });
  if (error) return falhou("notify_agent", "não foi possível criar a notificação", error);
  return { type: "notify_agent", ok: true };
}

async function actStartSequence(
  admin: Admin,
  orgId: string,
  params: Record<string, string>,
  ctx: { contactId: string | null },
): Promise<ActionResult> {
  const sequenceId = params.sequence_id;
  if (!sequenceId) return { type: "start_sequence", ok: false, msg: "escolha a sequência na automação" };
  if (!ctx.contactId) return { type: "start_sequence", ok: false, msg: "este evento não tem contato para a sequência" };

  // Sequência pertence ao org.
  const { data: seq } = await admin
    .from("email_sequences")
    .select("id")
    .eq("id", sequenceId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (!seq) return { type: "start_sequence", ok: false, msg: "a sequência desta ação não existe mais" };

  // Evita inscrição duplicada (mesma sequência + contato).
  const { data: existing } = await admin
    .from("email_sequence_enrollments")
    .select("id")
    .eq("sequence_id", sequenceId)
    .eq("contact_id", ctx.contactId)
    .eq("org_id", orgId)
    .maybeSingle();
  if (existing) return { type: "start_sequence", ok: true };

  const { error } = await admin.from("email_sequence_enrollments").insert({
    org_id: orgId,
    sequence_id: sequenceId,
    contact_id: ctx.contactId,
    status: "active",
    current_step: 0,
  });
  if (error) return falhou("start_sequence", "não foi possível iniciar a sequência", error);
  return { type: "start_sequence", ok: true };
}

async function runAction(
  admin: Admin,
  orgId: string,
  action: Action,
  ctx: { contactId: string | null; dealId: string | null; data: Json; automationName: string; automationId: string },
): Promise<ActionResult> {
  const params = action.params ?? {};
  switch (action.type) {
    case "ai_outreach":
      return actAiOutreach(orgId, params, ctx);
    case "send_whatsapp":
      return actSendWhatsapp(admin, orgId, params, ctx);
    case "send_email":
      return actSendEmail(admin, orgId, params, ctx);
    case "create_activity":
      return actCreateActivity(admin, orgId, params, ctx);
    case "move_deal":
      return actMoveDeal(admin, orgId, params, ctx);
    case "add_tag":
      return actAddTag(admin, orgId, params, ctx);
    case "notify_agent":
      return actNotifyAgent(admin, orgId, params, ctx);
    case "start_sequence":
      return actStartSequence(admin, orgId, params, ctx);
    default:
      return { type: action.type, ok: false, msg: "esta ação não existe mais" };
  }
}

// ---------------------------------------------------------------------------
// Processa um único log já reivindicado (status='processing').
// ---------------------------------------------------------------------------
async function processLog(admin: Admin, log: Json): Promise<void> {
  const orgId = log.org_id as string;
  const automationId = log.automation_id as string;
  const triggerData = (log.trigger_data ?? {}) as Json;

  // Carrega a automação (escopo do org do log).
  const { data: automation } = await admin
    .from("automations")
    .select("id, name, is_active, trigger, conditions, actions, run_count, error_count")
    .eq("id", automationId)
    .eq("org_id", orgId)
    .maybeSingle();

  if (!automation) {
    await admin
      .from("automation_logs")
      .update({ status: "error", error_msg: "A automação não existe mais.", ran_at: new Date().toISOString() })
      .eq("id", log.id);
    return;
  }
  if (!automation.is_active) {
    await admin
      .from("automation_logs")
      .update({
        status: "ok",
        result: { skipped: "inactive" },
        ran_at: new Date().toISOString(),
      })
      .eq("id", log.id);
    return;
  }

  const triggerType = (automation.trigger as Json)?.type as string;

  // Condições (AND). Se não passar, não é erro: log 'ok' com skipped.
  if (!conditionsPass(automation.conditions, triggerData)) {
    await admin
      .from("automation_logs")
      .update({
        status: "ok",
        result: { skipped: "conditions" },
        ran_at: new Date().toISOString(),
      })
      .eq("id", log.id);
    await admin
      .from("automations")
      .update({ run_count: (automation.run_count ?? 0) + 1, last_run_at: new Date().toISOString() })
      .eq("id", automationId);
    return;
  }

  const { contactId, dealId } = await resolveEntities(admin, orgId, triggerType, triggerData);
  const ctx = {
    contactId, dealId, data: triggerData, automationName: String(automation.name ?? ""), automationId,
  };

  const actions: Action[] = Array.isArray(automation.actions)
    ? (automation.actions as Action[])
    : [];
  const results: ActionResult[] = [];
  for (const action of actions) {
    if (!action || typeof action !== "object" || typeof action.type !== "string") {
      results.push({ type: "invalid", ok: false, msg: "ação sem configuração" });
      continue;
    }
    try {
      results.push(await runAction(admin, orgId, action, ctx));
    } catch (err) {
      results.push(falhou(action.type, "a ação parou no meio por um erro inesperado", err instanceof Error ? err : { message: String(err) }));
    }
  }

  // Critério: log 'error' se QUALQUER ação falhou; senão 'ok'. As demais ações
  // sempre rodam (uma falha não interrompe as outras) — o result registra cada uma.
  const anyFailed = results.some((r) => !r.ok);
  const errorMsg = anyFailed
    ? results.filter((r) => !r.ok).map((r) => `${r.type}: ${r.msg}`).join("; ")
    : null;

  await admin
    .from("automation_logs")
    .update({
      status: anyFailed ? "error" : "ok",
      // Tudo pulado de propósito não é "Sucesso": o histórico mostra "Pulada", com o motivo.
      result: { actions: results, ...(results.length > 0 && results.every((r) => r.pulada) ? { skipped: "actions" } : {}) },
      error_msg: errorMsg,
      ran_at: new Date().toISOString(),
    })
    .eq("id", log.id);

  await admin
    .from("automations")
    .update({
      run_count: (automation.run_count ?? 0) + 1,
      error_count: (automation.error_count ?? 0) + (anyFailed ? 1 : 0),
      last_run_at: new Date().toISOString(),
    })
    .eq("id", automationId);
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    if (!(await cronAutorizado(req, admin))) return naoAutorizado();

    const { error: erroTravadas } = await admin
      .from("automation_logs")
      .update({ status: "error", error_msg: "A execução parou no meio. Confira o que já foi feito." })
      .eq("status", "processing")
      .lt("ran_at", new Date(Date.now() - TRAVADA_MS).toISOString());
    if (erroTravadas) console.error(`[automacao] execuções paradas não marcadas: ${erroTravadas.message}`);

    // Pega candidatos 'queued' mais antigos primeiro.
    const { data: candidates, error: selErr } = await admin
      .from("automation_logs")
      .select("id")
      .eq("status", "queued")
      .order("ran_at", { ascending: true })
      .limit(BATCH_LIMIT);
    if (selErr) return json({ error: selErr.message }, 500);

    let processed = 0;
    for (const cand of candidates ?? []) {
      // Reivindica de forma atômica: só quem conseguir virar 'queued'→'processing'
      // processa (evita corrida entre execuções concorrentes do cron).
      const { data: claimed } = await admin
        .from("automation_logs")
        .update({ status: "processing", ran_at: new Date().toISOString() })
        .eq("id", cand.id)
        .eq("status", "queued")
        .select("id, org_id, automation_id, trigger_data")
        .maybeSingle();
      if (!claimed) continue; // já reivindicado por outra execução.

      try {
        await processLog(admin, claimed as Json);
      } catch (err) {
        console.error(`[automacao] log ${cand.id}: ${err instanceof Error ? err.message : String(err)}`);
        await admin
          .from("automation_logs")
          .update({
            status: "error",
            error_msg: "A execução parou no meio por um erro inesperado.",
            ran_at: new Date().toISOString(),
          })
          .eq("id", cand.id);
      }
      processed++;
    }

    return json({ ok: true, processed });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
