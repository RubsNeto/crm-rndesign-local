// deno test --allow-env --allow-read supabase/functions/webhook-inbound/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const CHAVE = "fcrm_teste";
const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(CHAVE)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
const NEGOCIO = "11111111-1111-4111-8111-111111111111";

const comChave = (tabelas: Record<string, Linha[]> = {}, opcoes: Parameters<typeof usarBanco>[1] = {}) =>
  usarBanco({
    webhook_inbound_keys: [{ id: "k1", org_id: "org-1", name: "n8n", is_active: true, key_hash: hash }],
    pipelines: [{ id: "p1", org_id: "org-1", is_default: true }],
    pipeline_stages: [
      { id: "e1", org_id: "org-1", name: "Proposta", order: 1, pipeline_id: "p1", win_probability: 40 },
      { id: "e2", org_id: "org-1", name: "Contrato", order: 2, pipeline_id: "p1", win_probability: 80 },
    ],
    ...tabelas,
  }, { unicas: { webhook_inbound_logs: [["key_id", "idempotency_key"]] }, rpcs: { mover_negocio: () => true, registrar_origem_do_contato: () => true }, ...opcoes });
const enviar = (corpo: unknown, headers: Record<string, string> = {}) => chamar(corpo, { Authorization: `Bearer ${CHAVE}`, ...headers });

const perdido = () => ({
  id: NEGOCIO, org_id: "org-1", contact_id: null, status: "lost", probability: 0, loss_reason_id: "m1", stage_id: "e1",
  stage: { pipeline_id: "p1" },
});

Deno.test("deal.update com status open num negócio perdido: volta à chance da etapa e perde o motivo", async () => {
  const banco = comChave({ deals: [perdido()] });
  const r = await enviar({ action: "deal.update", data: { deal_id: NEGOCIO, status: "open" } });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const { status, probability, loss_reason_id } = banco.tabelas.deals[0];
  assert.deepEqual({ status, probability, loss_reason_id }, { status: "open", probability: 40, loss_reason_id: null });
});

// A `mover_negocio` leva a chance da etapa junto, e o histórico diz qual integração moveu.
const PARA_O_CONTRATO = { p_deal: NEGOCIO, p_stage: "e2", p_origem: "automacao", p_motivo: 'Integração "n8n"', p_trocar_funil: false };

Deno.test("trocar de etapa, reabrindo ou não, passa pela mover_negocio", async () => {
  for (const negocio of [perdido(), { ...perdido(), status: "open", probability: 40 }]) {
    const banco = comChave({ deals: [negocio] });
    const r = await enviar({ action: "deal.update", data: { deal_id: NEGOCIO, status: "open", stage: "Contrato" } });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.deepEqual(banco.gravados("rpc/mover_negocio"), [PARA_O_CONTRATO]);
    assert.equal(banco.gravados("deals", "PATCH").some((d) => "stage_id" in d), false);
  }
});

Deno.test("a etapa em que o negócio já está não mexe na chance que a equipe ajustou", async () => {
  const banco = comChave({ deals: [{ ...perdido(), status: "open", probability: 65 }] });
  assert.equal((await enviar({ action: "deal.update", data: { deal_id: NEGOCIO, stage: "Proposta" } })).status, 200);
  assert.deepEqual([banco.gravados("rpc/mover_negocio"), banco.tabelas.deals[0].probability], [[], 65]);
});

Deno.test("se o negócio não mudou de etapa, quem chamou fica sabendo", async () => {
  comChave({ deals: [{ ...perdido(), status: "open" }] }, { rpcs: { mover_negocio: () => false } });
  assert.equal((await enviar({ action: "deal.update", data: { deal_id: NEGOCIO, stage: "Contrato" } })).status, 409);
});

const daAna = () => comChave({
  contacts: [{ id: "c1", org_id: "org-1", email: "ana@cliente.com", merged_into_id: null }],
  deals: [{ ...perdido(), contact_id: "c1", status: "open", probability: 40, value: 100 }],
});
const DA_ANA = { customer: { email: "ana@cliente.com" } };

Deno.test("contrato assinado e pagamento confirmado ganham o negócio aberto do contato, e a nota fica nele", async () => {
  for (const [corpo, valor] of [
    [{ event: "envelope.completed", data: { ...DA_ANA, envelope: { title: "Proposta" } } }, 100],
    [{ event: "transaction.confirmed", data: { ...DA_ANA, amount: "1.250,90" } }, 1250.9],
  ] as const) {
    const banco = daAna();
    const r = await enviar(corpo);
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.deepEqual([r.corpo.deal_id, r.corpo.deal_won], [NEGOCIO, true]);
    const { status, probability, value } = banco.tabelas.deals[0];
    assert.deepEqual({ status, probability, value }, { status: "won", probability: 100, value: valor });
    assert.equal(banco.gravados("activities")[0].deal_id, NEGOCIO);
  }
});

Deno.test("sem o id do negócio, vale o aberto do contato", async () => {
  const banco = daAna();
  const r = await enviar({ action: "deal.update", data: { email: "ana@cliente.com", stage: "Contrato", value: "2.000,00" } });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.deepEqual([banco.gravados("rpc/mover_negocio"), banco.tabelas.deals[0].value], [[PARA_O_CONTRATO], 2000]);
});

Deno.test("etiqueta vazia na lista não derruba o contato", async () => {
  const banco = comChave({ contacts: [], tags: [], contact_tags: [] });
  const r = await enviar({ action: "contact.upsert", data: { email: "ana@cliente.com", tags: [null, "VIP", { name: "Feira" }] } });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.deepEqual(banco.tabelas.tags.map((t) => t.name), ["VIP", "Feira"]);
});

Deno.test("negócio que já está em aberto não perde a chance que tem", async () => {
  const banco = comChave({ deals: [{ ...perdido(), status: "open", probability: 65 }] });
  await enviar({ action: "deal.update", data: { deal_id: NEGOCIO, status: "open" } });
  assert.equal(banco.tabelas.deals[0].probability, 65);
});

const haMinutos = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const LEAD = { action: "contact.upsert", data: { email: "ana@cliente.com", name: "Ana" } };
const reservada = (extra: Linha) => ({ id: "log-1", org_id: "org-1", key_id: "k1", idempotency_key: "ped-1", status: "processing", http_status: 102, ...extra });
const repetir = () => enviar(LEAD, { "Idempotency-Key": "ped-1" });

Deno.test("a chamada que morreu no meio não prende a Idempotency-Key: depois de 2 minutos a repetição vale (INT-12)", async () => {
  const banco = comChave({ webhook_inbound_logs: [reservada({ created_at: haMinutos(3) })], contacts: [] });
  const r = await repetir();
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(banco.tabelas.contacts.length, 1);
  // O desfecho fica na mesma linha, e a próxima repetição recebe a resposta dela.
  assert.deepEqual(banco.tabelas.webhook_inbound_logs.map((l) => l.status), ["success"]);
  assert.equal((await repetir()).corpo.duplicate, true);
  assert.equal(banco.tabelas.contacts.length, 1);
});

Deno.test("de duas repetições juntas, só uma assume a chamada que morreu", async () => {
  // A outra assumiu entre a leitura e a gravação desta.
  const banco = comChave({ webhook_inbound_logs: [reservada({ created_at: haMinutos(3) })], contacts: [] }, {
    falhar: (p) => {
      if (p.tabela === "webhook_inbound_logs" && p.metodo === "PATCH") banco.tabelas.webhook_inbound_logs[0].created_at = haMinutos(0);
      return null;
    },
  });
  assert.equal((await repetir()).status, 409);
  assert.equal(banco.tabelas.contacts.length, 0);
});

Deno.test("a chamada demorada terminou bem na hora da repetição: não faz de novo", async () => {
  const banco = comChave({ webhook_inbound_logs: [reservada({ created_at: haMinutos(3) })], contacts: [] }, {
    falhar: (p) => {
      if (p.tabela === "webhook_inbound_logs" && p.metodo === "PATCH") banco.tabelas.webhook_inbound_logs[0].status = "success";
      return null;
    },
  });
  assert.equal((await repetir()).status, 409);
  assert.equal(banco.tabelas.contacts.length, 0);
});

Deno.test("a chamada que ainda está rodando continua respondendo 409", async () => {
  const banco = comChave({ webhook_inbound_logs: [reservada({ created_at: haMinutos(1) })], contacts: [] });
  assert.equal((await repetir()).status, 409);
  assert.equal(banco.tabelas.contacts.length, 0);
});

const REUNIAO = (start_time: unknown) => ({ event: "appointment.scheduled", data: { contact: { email: "ana@cliente.com" }, start_time } });

Deno.test("a reunião sem fuso é a do horário de Brasília", async () => {
  const banco = comChave({ contacts: [] });
  const r = await enviar(REUNIAO("2026-12-31T10:00"));
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(banco.gravados("activities")[0].due_date, "2026-12-31T13:00:00.000Z");
});

Deno.test("data que não dá para entender é 422 com o formato, e nem o contato é gravado (INT-22)", async () => {
  const banco = comChave({ contacts: [] });
  const r = await enviar(REUNIAO("amanhã"));
  assert.equal(r.status, 422);
  assert.equal(r.corpo.error, 'Não entendi a data "amanhã". Confira se ela existe e escreva como 18/11/2026.');
  assert.deepEqual([banco.tabelas.contacts.length, banco.gravados("activities").length], [0, 0]);
});

for (const [tabela, metodo, corpo, frase] of [
  ["contacts", "POST", LEAD, "Falha ao criar o contato. Não deu para concluir agora. Tente de novo em instantes."],
  ["activities", "POST", REUNIAO(null), "Falha ao criar a atividade. Não deu para concluir agora. Tente de novo em instantes."],
  ["webhook_inbound_logs", "POST", LEAD, "Falha ao registrar a chamada. Não deu para concluir agora. Tente de novo em instantes."],
] as const) {
  Deno.test(`o banco falhou ao gravar em ${tabela}: 500 com a frase, sem a mensagem crua (SEG-12)`, async () => {
    const banco = comChave({ contacts: [] }, {
      falhar: (p) => (p.tabela === tabela && p.metodo === metodo && (p.corpo as Linha).status !== "failed" ? { code: "57014", message: "canceling statement: contacts_pkey" } : null),
    });
    const r = await enviar(corpo, { "Idempotency-Key": "ped-9" });
    assert.deepEqual([r.status, r.corpo.error], [500, frase]);
    assert.ok(!JSON.stringify(banco.tabelas).includes("contacts_pkey"));
  });
}

// De onde o lead veio. O contrato está em docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md.
const DO_GESTOR = {
  name: "Ana Souza", email: "ana@cliente.com", custom_fields: { cor: "azul" },
  utm: { source: "facebook", campaign: "Implantes" }, ad: { platform: "meta", ad_id: "A1", campaign_id: "C1" },
};
const DO_ANUNCIO = {
  utm_source: "facebook", utm_campaign: "Implantes", anuncio_id: "A1", anuncio_campanha_id: "C1", anuncio_plataforma: "meta",
};
const semContato = () => comChave({ contacts: [], deals: [] });

Deno.test("lead.created com o anúncio: o contato nasce com a campanha, e o negócio vem depois dele", async () => {
  const banco = semContato();
  const r = await enviar({ action: "lead.created", data: DO_GESTOR });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const [c] = banco.tabelas.contacts;
  assert.deepEqual([c.source, c.custom_fields], ["meta_ads", { cor: "azul", ...DO_ANUNCIO }]);
  const gravou = banco.pedidos.filter((p) => p.metodo === "POST" && ["contacts", "deals"].includes(p.tabela)).map((p) => p.tabela);
  assert.deepEqual(gravou, ["contacts", "deals"]);
  assert.deepEqual(banco.gravados("rpc/registrar_origem_do_contato"), []);
});

Deno.test("a origem escrita por quem chamou vale mais que a do anúncio; sem nenhuma, fica o nome da chave", async () => {
  for (const [dados, source] of [
    [{ ...DO_GESTOR, source: "indicacao" }, "indicacao"],
    [{ email: "ana@cliente.com", utm_source: "newsletter" }, "newsletter"],
    [{ email: "ana@cliente.com" }, "webhook: n8n"],
  ] as const) {
    const banco = semContato();
    await enviar({ action: "lead.created", data: dados });
    assert.equal(banco.tabelas.contacts[0].source, source);
  }
});

Deno.test("quem já estava no CRM: a campanha vai para o banco decidir, e só as respostas entram direto", async () => {
  const banco = comChave({
    contacts: [{ id: "c1", org_id: "org-1", first_name: "Ana", email: "ana@cliente.com", merged_into_id: null, custom_fields: { utm_campaign: "Antiga" } }], deals: [],
  });
  await enviar({ action: "lead.created", data: { ...DO_GESTOR, custom_fields: { cor: "azul", utm_campaign: "Implantes" } } });
  assert.deepEqual(banco.tabelas.contacts[0].custom_fields, { utm_campaign: "Antiga", cor: "azul" });
  assert.deepEqual(banco.gravados("rpc/registrar_origem_do_contato"), [{ p_org: "org-1", p_contact: "c1", p_campos: DO_ANUNCIO, p_origem: "meta_ads" }]);
});

Deno.test("contact.upsert grava o que foi enviado, inclusive a campanha", async () => {
  const banco = comChave({ contacts: [{ id: "c1", org_id: "org-1", email: "ana@cliente.com", merged_into_id: null, custom_fields: { utm_campaign: "Antiga" } }] });
  await enviar({ action: "contact.upsert", data: { email: "ana@cliente.com", custom_fields: { utm_campaign: "Corrigida" } } });
  assert.deepEqual(banco.tabelas.contacts[0].custom_fields, { utm_campaign: "Corrigida" });
});

Deno.test("o e-mail é de um contato e o WhatsApp já é de outro: o lead entra, e cada um fica com o seu", async () => {
  const banco = comChave({
    contacts: [
      { id: "c1", org_id: "org-1", first_name: "Ana", last_name: null, email: "ana@cliente.com", whatsapp_phone: null, phone: null, merged_into_id: null, custom_fields: {} },
      { id: "c2", org_id: "org-1", first_name: "Bia", email: null, whatsapp_phone: "5511987654321", phone: null, merged_into_id: null },
    ],
    deals: [],
  }, {
    falhar: (p) => p.tabela === "contacts" && p.metodo === "PATCH" && (p.corpo as Linha).whatsapp_phone
      ? { code: "23505", message: 'duplicate key value violates unique constraint "uniq_contact_whatsapp_por_org"' } : null,
  });
  const r = await enviar({ action: "lead.created", data: { name: "Ana Prado", email: "ana@cliente.com", phone: "11987654321", custom_fields: { cor: "azul" } } });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const [ana, bia] = banco.tabelas.contacts;
  assert.deepEqual([ana.last_name, ana.custom_fields, ana.whatsapp_phone], ["Prado", { cor: "azul" }, null]);
  assert.equal(bia.whatsapp_phone, "5511987654321");
  assert.equal(banco.gravados("deals")[0].contact_id, "c1");
});

Deno.test("só a campanha no custom_fields não vira uma gravação à toa no contato", async () => {
  const banco = comChave({ contacts: [{ id: "c1", org_id: "org-1", first_name: "Ana", email: "ana@cliente.com", merged_into_id: null, custom_fields: {} }], deals: [] });
  await enviar({ action: "lead.created", data: { email: "ana@cliente.com", custom_fields: { utm_campaign: "Implantes" } } });
  assert.deepEqual(banco.gravados("contacts", "PATCH"), []);
  assert.equal(banco.gravados("rpc/registrar_origem_do_contato").length, 1);
});
