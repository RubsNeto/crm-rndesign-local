// Avisos de agendamento do Cal.com: a reserva vira reunião na Agenda, muda de horário e é
// cancelada junto com a de lá.
//
// O administrador cola no Cal.com o endereço desta function com ?org=<id da empresa>. Sem a
// integração ligada, o aviso é ignorado. Assinatura obrigatória: o cabeçalho x-cal-signature-256
// (HMAC-SHA256 em hex do corpo) é conferido com a chave secreta da empresa, gerada na tela.
//
// A atividade no histórico e o aviso ao responsável nascem no banco, com a reunião. Daqui só saem
// quando ninguém é responsável ou quando o horário bate com outra reunião da Agenda.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { formatarQuando } from "../_shared/agenda.ts";
import { acharContatoPeloTelefone } from "../_shared/conversa.ts";
import { erroPublico } from "../_shared/erroPublico.ts";
import { cortar } from "../_shared/cortar.ts";
import { servir } from "../_shared/distribuicao.ts";
import { linkHttp } from "../_shared/html.ts";
import { acharPorEmail, LINHAS_POR_EMAIL, literalIlike } from "../_shared/literal.ts";
import { hmacSha256Hex, iguais } from "../_shared/seguranca.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Json = Record<string, unknown>;
type Evento = "criada" | "remarcada" | "cancelada";
const EVENTOS: Record<string, Evento> = {
  "": "criada", BOOKING_CREATED: "criada", BOOKING_RESCHEDULED: "remarcada", BOOKING_CANCELLED: "cancelada",
};
/** Outra reunião da mesma pessoa (ou da empresa, sem responsável) já ocupa o horário. */
const HORARIO_OCUPADO = "23P01";
const MEIA_HORA = 30 * 60_000;

const texto = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

interface Reserva {
  uid: string | null;
  /** O id da reserva que esta substitui, na remarcação. */
  anterior: string | null;
  titulo: string;
  inicio: Date;
  fim: Date;
  nome: string;
  email: string;
  telefone: string;
  link: string | null;
}

function lerReserva(p: Json): Reserva | null {
  const inicio = new Date(texto(p.startTime));
  if (isNaN(inicio.getTime())) return null;
  const fim = new Date(texto(p.endTime));
  const participante = ((p.attendees as Json[] | undefined) ?? [])[0] ?? {};
  const respostas = (p.responses ?? {}) as Record<string, { value?: unknown } | undefined>;
  return {
    uid: texto(p.uid) || null,
    anterior: texto(p.rescheduleUid) || null,
    titulo: texto(p.title) || "Reunião pelo Cal.com",
    inicio,
    fim: fim > inicio ? fim : new Date(inicio.getTime() + MEIA_HORA),
    nome: texto(participante.name),
    email: texto(participante.email),
    telefone: texto(participante.phoneNumber) || texto(respostas.attendeePhoneNumber?.value),
    link: linkHttp((p.videoCallData as Json | undefined)?.url) ?? linkHttp(p.location),
  };
}

async function acharContato(admin: SupabaseClient, orgId: string, { email, telefone }: Reserva): Promise<{ id: string; owner_id: string | null } | null> {
  if (email) {
    const { data, error } = await admin.from("contacts").select("id, owner_id, email").eq("org_id", orgId)
      .is("merged_into_id", null).ilike("email", literalIlike(email)).limit(LINHAS_POR_EMAIL);
    if (error) throw error;
    const achado = acharPorEmail(data, email);
    if (achado) return achado;
  }
  const porTelefone = telefone ? await acharContatoPeloTelefone(admin, orgId, telefone) : null;
  if (!porTelefone) return null;
  const { data, error } = await admin.from("contacts").select("id, owner_id").eq("id", porTelefone.id).maybeSingle();
  if (error) throw error;
  return data;
}

servir(async (req) => {
  if (req.method !== "POST") return json({ ok: true });

  try {
    const orgId = new URL(req.url).searchParams.get("org");
    if (!orgId) return json({ error: "Parâmetro org ausente." }, 400);
    const raw = await req.text();
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: integration } = await admin
      .from("integration_configs")
      .select("config, is_active")
      .eq("org_id", orgId)
      .eq("provider", "calcom")
      .maybeSingle();
    if (!integration?.is_active) return json({ skipped: "integração Cal.com inativa para a org" });

    const config = (integration.config ?? {}) as { link_deal?: boolean; notify_agent?: boolean; webhook_secret?: string };
    const signature = req.headers.get("x-cal-signature-256") ?? "";
    if (!config.webhook_secret || !signature || !iguais(signature, await hmacSha256Hex(config.webhook_secret, raw))) {
      return json({ error: "Assinatura inválida. Confira a chave secreta do aviso no Cal.com." }, 401);
    }

    const aviso = JSON.parse(raw || "{}") as Json;
    const evento = EVENTOS[String(aviso.triggerEvent ?? "")];
    if (!evento) return json({ skipped: `evento ${aviso.triggerEvent} ignorado` });
    const payload = (aviso.payload ?? {}) as Json;

    /** A reunião que nasceu daquela reserva. */
    const reuniaoDe = async (uid: string | null) => {
      if (!uid) return null;
      const { data, error } = await admin.from("appointments").select("id, status").eq("org_id", orgId).eq("source", "calcom")
        .eq("external_event_id", uid).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data as { id: string; status: string } | null;
    };
    const mudar = async (id: string, campos: Json) => (await admin.from("appointments").update(campos).eq("id", id)).error;

    if (evento === "cancelada") {
      const marcada = await reuniaoDe(texto(payload.uid) || null);
      if (!marcada || !["scheduled", "confirmed"].includes(marcada.status)) return json({ skipped: "a reunião não está marcada no CRM" });
      const motivo = cortar(texto(payload.cancellationReason), 300);
      const erro = await mudar(marcada.id, { status: "cancelled", cancel_reason: motivo || "Cancelada pelo Cal.com" });
      if (erro) throw erro;
      return json({ ok: true, appointment_id: marcada.id });
    }

    const reserva = lerReserva(payload);
    if (!reserva) return json({ error: "O aviso veio sem o horário da reunião." }, 422);
    const repetida = await reuniaoDe(reserva.uid);
    if (repetida) return json({ ok: true, appointment_id: repetida.id, repetida: true });

    const horario = {
      title: reserva.titulo, starts_at: reserva.inicio.toISOString(), ends_at: reserva.fim.toISOString(),
      meeting_url: reserva.link, external_event_id: reserva.uid,
    };
    const antiga = evento === "remarcada" ? await reuniaoDe(reserva.anterior) : null;
    if (antiga) {
      const erro = await mudar(antiga.id, { ...horario, status: "scheduled", cancel_reason: null });
      if (!erro) return json({ ok: true, appointment_id: antiga.id });
      if (erro.code !== HORARIO_OCUPADO) throw erro;
      // O horário antigo não vale mais, e o novo entra pelo caminho do horário ocupado, abaixo.
      const naoCancelou = await mudar(antiga.id, { status: "cancelled", cancel_reason: "Remarcada pelo Cal.com" });
      if (naoCancelou) throw naoCancelou;
    }

    const contato = await acharContato(admin, orgId, reserva);
    let dealId: string | null = null;
    let ownerId = contato?.owner_id ?? null;
    if (config.link_deal !== false && contato) {
      const { data: deal, error } = await admin.from("deals").select("id, owner_id").eq("org_id", orgId).eq("contact_id", contato.id)
        .eq("status", "open").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      dealId = deal?.id ?? null;
      ownerId = ownerId ?? deal?.owner_id ?? null;
    }

    const { data: empresa } = await admin.from("organizations").select("timezone").eq("id", orgId).maybeSingle();
    const fuso = texto(empresa?.timezone) || "America/Sao_Paulo";
    const quem = reserva.nome || reserva.email || "Um contato";
    const detalhes = [
      reserva.nome || reserva.email ? `Participante: ${[reserva.nome, reserva.email && `(${reserva.email})`].filter(Boolean).join(" ")}` : "",
      "Marcada pelo Cal.com.",
    ].filter(Boolean).join("\n");
    const semAviso = config.notify_agent === false;

    const { data: reuniao, error: naoMarcou } = await admin.from("appointments").insert({
      org_id: orgId, contact_id: contato?.id ?? null, deal_id: dealId, owner_id: ownerId, ...horario, description: detalhes,
      timezone: fuso, source: "calcom", calendar_sync_status: "none",
      metadata: { calcom_uid: reserva.uid, attendee: reserva.email || null, ...(semAviso ? { sem_aviso: true } : {}) },
    }).select("id, activity_id").single();
    if (naoMarcou && naoMarcou.code !== HORARIO_OCUPADO) throw naoMarcou;

    let atividade = (reuniao?.activity_id as string | null | undefined) ?? null;
    if (naoMarcou) {
      const { data, error } = await admin.from("activities").insert({
        org_id: orgId, type: "meeting", title: `Reunião: ${reserva.titulo}`, body: `${detalhes}\nEsse horário já tinha outra reunião na Agenda.`,
        due_date: horario.starts_at, contact_id: contato?.id ?? null, deal_id: dealId, user_id: ownerId,
      }).select("id").single();
      if (error) throw error;
      atividade = data.id;
    }

    if (!semAviso && (naoMarcou || !ownerId)) {
      const quando = formatarQuando(reserva.inicio, fuso);
      const conteudo = {
        p_org: orgId, p_event_type: "agendamento_confirmado",
        p_title: naoMarcou ? `Horário em dobro: ${reserva.titulo}` : "Reunião marcada pelo Cal.com",
        p_body: naoMarcou
          ? `${quem} marcou pelo Cal.com para ${quando}, e a Agenda já tem outra reunião nesse horário.`
          : `${quem} marcou ${reserva.titulo} para ${quando}.`,
        p_entity_type: reuniao ? "appointment" : "activity", p_entity_id: reuniao?.id ?? atividade,
      };
      const { error } = ownerId
        ? await admin.rpc("create_notification", { ...conteudo, p_user: ownerId })
        : await admin.rpc("notify_org_admins", conteudo);
      if (error) console.error(`[calcom-webhook] aviso não criado (código ${error.code ?? "sem código"})`);
    }

    return json({ ok: true, appointment_id: reuniao?.id ?? null, contact_id: contato?.id ?? null, deal_id: dealId, activity_id: atividade });
  } catch (err) {
    const { status, frase } = erroPublico("calcom-webhook", err);
    return json({ error: frase }, status);
  }
});
