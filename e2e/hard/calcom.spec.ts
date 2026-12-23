import { expect, test } from "@playwright/test";
import { ctx, hmacHex, Limpeza, MARCADOR, ok, postFunction, uid, type Ctx } from "./ctx";

/**
 * Agendamento pelo Cal.com: BOOKING_CREATED assinado com o secret da empresa
 * (x-cal-signature-256, HMAC-SHA256 hex do corpo) vira reunião na Agenda, ligada ao
 * contato e ao negócio aberto dele, e a remarcada ou cancelada lá muda aqui também.
 */

test.describe.configure({ mode: "serial" });
test.skip(!process.env.HARD, "hard smoke: rode com npm run test:hard");

let c: Ctx;
const limpeza = new Limpeza();
const secret = uid();
const email = `e2ehard.${uid().slice(0, 8)}@exemplo.com`;
let contatoId = "";
let dealId = "";

const DIA = 86_400_000;
function booking(trigger: string, titulo: string, extra: { uid?: string; rescheduleUid?: string; dias?: number } = {}) {
  const inicio = Date.now() + (extra.dias ?? 1) * DIA;
  return JSON.stringify({
    triggerEvent: trigger,
    createdAt: new Date().toISOString(),
    payload: {
      title: titulo,
      uid: extra.uid,
      rescheduleUid: extra.rescheduleUid,
      startTime: new Date(inicio).toISOString(),
      endTime: new Date(inicio + 30 * 60_000).toISOString(),
      attendees: [{ email, name: `${MARCADOR} Cal`, timeZone: "America/Sao_Paulo" }],
      organizer: { email: "consultoria@exemplo.com", name: "Consultoria" },
    },
  });
}

test.beforeAll(async () => {
  c = await ctx();

  const original = ok(await c.db.from("integration_configs").select("id, config, is_active").eq("org_id", c.orgId).eq("provider", "calcom").maybeSingle(), "ler Cal.com");
  if (original) {
    limpeza.add("restaurar Cal.com", async () =>
      ok(await c.db.from("integration_configs").update({ config: original.config, is_active: original.is_active }).eq("id", original.id), "restaurar Cal.com"));
    ok(await c.db.from("integration_configs").update({
      config: { ...(original.config as object), scheduling_link: "https://cal.com/e2e/30min", webhook_secret: secret },
      is_active: true,
    }).eq("id", original.id), "ativar Cal.com");
  } else {
    const row = ok(await c.db.from("integration_configs").insert({
      org_id: c.orgId, provider: "calcom", is_active: true,
      config: { scheduling_link: "https://cal.com/e2e/30min", webhook_secret: secret, link_deal: true, notify_agent: true },
    }).select("id").single(), "criar Cal.com");
    limpeza.add("apagar Cal.com", async () => ok(await c.db.from("integration_configs").delete().eq("id", row.id), "apagar Cal.com"));
  }

  const contato = ok(await c.db.from("contacts").insert({ org_id: c.orgId, first_name: `${MARCADOR} Cal`, email }).select("id").single(), "contato");
  contatoId = contato.id;
  const deal = ok(await c.db.from("deals").insert({ org_id: c.orgId, title: `Negócio ${MARCADOR} Cal`, contact_id: contatoId, status: "open" }).select("id").single(), "negócio");
  dealId = deal.id;
  limpeza.add("contato Cal.com", async () => {
    ok(await c.db.from("appointments").delete().eq("contact_id", contatoId), "apagar reuniões");
    ok(await c.db.from("activities").delete().eq("contact_id", contatoId), "apagar atividades");
    ok(await c.db.from("deals").delete().eq("contact_id", contatoId), "apagar negócios");
    ok(await c.db.from("contacts").delete().eq("id", contatoId), "apagar contato");
  });
});

test.afterAll(async () => {
  await limpeza.rodar();
});

async function avisar(corpo: string) {
  const r = await postFunction(c, `calcom-webhook?org=${c.orgId}`, corpo, { "x-cal-signature-256": hmacHex(secret, corpo) });
  expect(r.status, r.texto).toBe(200);
  return r.json;
}

test("a reserva vira uma reunião, muda de horário e é cancelada junto com a do Cal.com", async () => {
  const titulo = `Demo ${MARCADOR} ${uid().slice(0, 6)}`;
  const [primeira, segunda] = [uid(), uid()];
  const reuniao = async () => ok(await c.db.from("appointments").select("id, status, starts_at, contact_id, deal_id, activity_id").eq("title", titulo), "reuniões");
  const atividades = async () => ok(await c.db.from("activities").select("type, title, contact_id, deal_id").eq("contact_id", contatoId).like("title", `%${titulo}`), "atividades");

  await avisar(booking("BOOKING_CREATED", titulo, { uid: primeira }));
  await avisar(booking("BOOKING_CREATED", titulo, { uid: primeira }));
  const [marcada, ...resto] = await reuniao();
  expect(resto, "o mesmo aviso duas vezes não marca outra").toHaveLength(0);
  expect(marcada).toMatchObject({ status: "scheduled", contact_id: contatoId, deal_id: dealId });
  expect(await atividades(), "uma linha só no histórico").toEqual([{ type: "meeting", title: `Reunião: ${titulo}`, contact_id: contatoId, deal_id: dealId }]);

  await avisar(booking("BOOKING_RESCHEDULED", titulo, { uid: segunda, rescheduleUid: primeira, dias: 3 }));
  const [remarcada, ...outras] = await reuniao();
  expect(outras).toHaveLength(0);
  expect(remarcada.id).toBe(marcada.id);
  expect(new Date(remarcada.starts_at).getTime() - new Date(marcada.starts_at).getTime()).toBeGreaterThan(1.9 * DIA);

  await avisar(booking("BOOKING_CANCELLED", titulo, { uid: segunda }));
  expect((await reuniao())[0].status).toBe("cancelled");
  expect((await atividades())[0].title).toBe(`Reunião cancelada: ${titulo}`);
});

test("sem assinatura, com assinatura errada ou com org errada: nada é criado", async () => {
  const titulo = `Falsa ${MARCADOR} ${uid().slice(0, 6)}`;
  const corpo = booking("BOOKING_CREATED", titulo);
  expect((await postFunction(c, `calcom-webhook?org=${c.orgId}`, corpo)).status).toBe(401);
  expect((await postFunction(c, `calcom-webhook?org=${c.orgId}`, corpo, { "x-cal-signature-256": hmacHex("outro", corpo) })).status).toBe(401);
  const outraOrg = await postFunction(c, "calcom-webhook?org=00000000-0000-0000-0000-000000000000", corpo, { "x-cal-signature-256": hmacHex(secret, corpo) });
  expect(outraOrg.json?.skipped).toBeTruthy();

  const reunioes = ok(await c.db.from("appointments").select("id").eq("title", titulo), "ler");
  expect(reunioes).toHaveLength(0);
});

test("outros eventos do Cal.com, e o cancelamento do que o CRM não conhece, são ignorados sem erro", async () => {
  const titulo = `Ignorada ${MARCADOR} ${uid().slice(0, 6)}`;
  expect((await avisar(booking("MEETING_ENDED", titulo, { uid: uid() })))?.skipped).toBeTruthy();
  expect((await avisar(booking("BOOKING_CANCELLED", titulo, { uid: uid() })))?.skipped).toBeTruthy();
});
