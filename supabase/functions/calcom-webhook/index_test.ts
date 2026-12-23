// deno test --allow-env --allow-read supabase/functions/calcom-webhook/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";
import { hmacSha256Hex } from "../_shared/seguranca.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "org-1";
const CHAVE = "chave-do-aviso";
const contato = (extra: Linha = {}): Linha => ({ id: "c1", org_id: ORG, owner_id: "u1", email: "ana@exemplo.com.br", merged_into_id: null, ...extra });
const reuniao = (extra: Linha = {}): Linha => ({
  id: "r1", org_id: ORG, source: "calcom", external_event_id: "reserva-1", status: "scheduled", starts_at: "2027-03-10T13:00:00.000Z",
  ends_at: "2027-03-10T13:30:00.000Z", created_at: "2026-12-01T00:00:00Z", ...extra,
});

function cenario(o: { contatos?: Linha[]; reunioes?: Linha[]; negocios?: Linha[]; config?: Linha; ocupado?: boolean; porTelefone?: Linha | null } = {}) {
  const ocupado = o.ocupado === true;
  return usarBanco({
    integration_configs: [{ org_id: ORG, provider: "calcom", is_active: true, config: { webhook_secret: CHAVE, ...o.config } }],
    organizations: [{ id: ORG, timezone: "America/Sao_Paulo" }],
    contacts: o.contatos ?? [contato()], appointments: o.reunioes ?? [], deals: o.negocios ?? [],
  }, {
    falhar: (p) => {
      if (!ocupado || p.tabela !== "appointments" || p.metodo === "GET" || !(p.corpo as Linha).starts_at) return null;
      return { code: "23P01", message: "conflicting key value violates exclusion constraint" };
    },
    rpcs: { achar_contato_pelo_telefone: () => o.porTelefone ?? null, create_notification: () => null, notify_org_admins: () => null },
  });
}

async function avisar(triggerEvent: string, payload: Linha = {}, chave = CHAVE) {
  const corpo = {
    triggerEvent,
    payload: {
      uid: "reserva-1", title: "Demonstração", startTime: "2027-03-10T13:00:00Z", endTime: "2027-03-10T13:45:00Z",
      attendees: [{ name: "Ana Lima", email: "Ana@Exemplo.com.br" }], ...payload,
    },
  };
  return await chamar(corpo, { "x-cal-signature-256": await hmacSha256Hex(chave, JSON.stringify(corpo)) }, `/?org=${ORG}`);
}

Deno.test("reserva criada: uma reunião na Agenda, ligada ao contato e ao negócio, e nada em dobro", async () => {
  const banco = cenario({ negocios: [{ id: "n1", org_id: ORG, contact_id: "c1", status: "open", owner_id: "u2" }] });
  const r = await avisar("BOOKING_CREATED", { videoCallData: { url: "https://meet.exemplo/abc" } });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const [marcada] = banco.gravados("appointments");
  assert.deepEqual(
    [marcada.title, marcada.contact_id, marcada.deal_id, marcada.owner_id, marcada.starts_at, marcada.ends_at, marcada.external_event_id, marcada.meeting_url],
    ["Demonstração", "c1", "n1", "u1", "2027-03-10T13:00:00.000Z", "2027-03-10T13:45:00.000Z", "reserva-1", "https://meet.exemplo/abc"],
  );
  assert.equal(marcada.description, "Participante: Ana Lima (Ana@Exemplo.com.br)\nMarcada pelo Cal.com.");
  // A atividade e o aviso ao responsável são do banco: daqui sairiam repetidos.
  assert.equal(banco.gravados("activities").length, 0);
  assert.equal(banco.gravados("rpc/create_notification").length + banco.gravados("rpc/notify_org_admins").length, 0);
});

Deno.test("o mesmo aviso de novo não marca outra", async () => {
  const banco = cenario({ reunioes: [reuniao()] });
  const r = await avisar("BOOKING_CREATED");
  assert.deepEqual([r.status, r.corpo.appointment_id, r.corpo.repetida], [200, "r1", true]);
  assert.equal(banco.gravados("appointments").length, 0);
});

Deno.test("sem responsável, os administradores são avisados com a data que se lê", async () => {
  const banco = cenario({ contatos: [] });
  await avisar("BOOKING_CREATED");
  const [aviso] = banco.gravados("rpc/notify_org_admins");
  assert.equal(aviso.p_body, "Ana Lima marcou Demonstração para quarta-feira, 10/03, 10:00.");
  assert.equal(aviso.p_entity_type, "appointment");
});

Deno.test("sem o e-mail no CRM, o contato é achado pelo telefone da reserva", async () => {
  const banco = cenario({ contatos: [contato({ email: null })], porTelefone: { id: "c1", avatar_synced_at: null } });
  await avisar("BOOKING_CREATED", { attendees: [{ name: "Ana", email: "ana@fora.com", phoneNumber: "+5511987654321" }] });
  assert.equal(banco.gravados("appointments")[0].contact_id, "c1");
});

Deno.test("reserva remarcada muda a reunião que já existe e passa a valer o id novo", async () => {
  const banco = cenario({ reunioes: [reuniao({ status: "no_show" })] });
  const r = await avisar("BOOKING_RESCHEDULED", { uid: "reserva-2", rescheduleUid: "reserva-1", startTime: "2027-03-12T17:00:00Z", endTime: "2027-03-12T17:30:00Z" });
  assert.equal(r.corpo.appointment_id, "r1");
  assert.equal(banco.gravados("appointments").length, 0);
  const [r1] = banco.tabelas.appointments;
  assert.deepEqual([r1.starts_at, r1.ends_at, r1.external_event_id, r1.status], ["2027-03-12T17:00:00.000Z", "2027-03-12T17:30:00.000Z", "reserva-2", "scheduled"]);
});

Deno.test("remarcação de reserva que o CRM não conhecia entra como reunião nova", async () => {
  const banco = cenario();
  await avisar("BOOKING_RESCHEDULED", { uid: "reserva-2", rescheduleUid: "reserva-1" });
  assert.equal(banco.gravados("appointments")[0].external_event_id, "reserva-2");
});

Deno.test("reserva cancelada cancela a reunião, com o motivo; a que já acabou fica como está", async () => {
  const banco = cenario({ reunioes: [reuniao()] });
  assert.equal((await avisar("BOOKING_CANCELLED", { cancellationReason: "Imprevisto" })).corpo.appointment_id, "r1");
  assert.deepEqual([banco.tabelas.appointments[0].status, banco.tabelas.appointments[0].cancel_reason], ["cancelled", "Imprevisto"]);

  const realizada = cenario({ reunioes: [reuniao({ status: "completed" })] });
  assert.ok((await avisar("BOOKING_CANCELLED")).corpo.skipped);
  assert.equal(realizada.tabelas.appointments[0].status, "completed");
  assert.ok((await avisar("BOOKING_CANCELLED", { uid: "outra" })).corpo.skipped);
});

Deno.test("horário já ocupado na Agenda: fica no histórico e o responsável sabe da coincidência", async () => {
  const banco = cenario({ ocupado: true });
  const r = await avisar("BOOKING_CREATED");
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(banco.gravados("activities")[0].title, "Reunião: Demonstração");
  const [aviso] = banco.gravados("rpc/create_notification");
  assert.deepEqual([aviso.p_user, aviso.p_title, aviso.p_entity_type], ["u1", "Horário em dobro: Demonstração", "activity"]);
});

Deno.test("remarcada para um horário ocupado: a antiga é cancelada, e não fica valendo o horário velho", async () => {
  const banco = cenario({ reunioes: [reuniao()], ocupado: true });
  await avisar("BOOKING_RESCHEDULED", { uid: "reserva-2", rescheduleUid: "reserva-1", startTime: "2027-03-12T17:00:00Z", endTime: "2027-03-12T17:30:00Z" });
  assert.equal(banco.tabelas.appointments[0].status, "cancelled");
  assert.equal(banco.gravados("activities")[0].due_date, "2027-03-12T17:00:00.000Z");
});

Deno.test("avisos desligados: a reunião entra calada", async () => {
  const banco = cenario({ config: { notify_agent: false }, contatos: [] });
  await avisar("BOOKING_CREATED");
  assert.equal((banco.gravados("appointments")[0].metadata as Linha).sem_aviso, true);
  assert.equal(banco.gravados("rpc/notify_org_admins").length, 0);
});

Deno.test("assinatura errada, evento de outro tipo e aviso sem horário não gravam nada", async () => {
  const banco = cenario({ reunioes: [reuniao()] });
  assert.equal((await avisar("BOOKING_CREATED", {}, "outra")).status, 401);
  assert.ok((await avisar("FORM_SUBMITTED")).corpo.skipped);
  assert.equal((await avisar("BOOKING_CREATED", { uid: "nova", startTime: null })).status, 422);
  assert.equal(banco.pedidos.filter((p) => p.metodo !== "GET").length, 0);
});

Deno.test("erro do banco não aparece para o Cal.com", async () => {
  usarBanco({ integration_configs: [{ org_id: ORG, provider: "calcom", is_active: true, config: { webhook_secret: CHAVE } }] }, {
    falhar: (p) => (p.tabela === "appointments" ? { code: "42501", message: "permission denied for table appointments" } : null),
  });
  const r = await avisar("BOOKING_CREATED");
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.corpo).includes("appointments"));
});
