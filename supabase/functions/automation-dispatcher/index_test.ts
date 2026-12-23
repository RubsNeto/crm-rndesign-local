// deno test --allow-env --allow-read supabase/functions/automation-dispatcher/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const rodar = () => chamar({}, { "x-cron-secret": "segredo" });
const haMinutos = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const ANA = { id: "ana", org_id: "org-1", first_name: "Ana", last_name: null, email: "ana@cliente.com", phone: "11987654321", whatsapp_phone: "5511987654321", is_demo: false, merged_into_id: null, company: null };
const NEGOCIO = { id: "n1", org_id: "org-1", contact_id: "ana", title: "Projeto" };
const NUMERO = {
  id: "conta-1", org_id: "org-1", provider: "evolution", channel: "whatsapp", label: "Vendas", role: "ativo", is_active: true, created_at: "2026-11-01T00:00:00Z",
  evolution: { server_url: "https://evo.empresa.com", api_key: "k", instance_name: "vendas", is_active: true },
};

const automacao = (acoes: Linha[], extra: Linha = {}): Linha => ({
  id: "a1", org_id: "org-1", name: "Minha regra", is_active: true, trigger: { type: "deal_stage_changed" }, conditions: [], actions: acoes, run_count: 0, error_count: 0, ...extra,
});
const naFila = (dados: Linha, extra: Linha = {}): Linha => ({
  id: "log", org_id: "org-1", automation_id: "a1", status: "queued", trigger_data: dados, result: null, error_msg: null, ran_at: haMinutos(1), ...extra,
});

function cenario(tabelas: Record<string, Linha[]>, opcoes: Parameters<typeof usarBanco>[1] = {}) {
  return usarBanco({
    contacts: [ANA], deals: [NEGOCIO], pipeline_stages: [{ id: "e2", org_id: "org-1" }], channel_accounts: [NUMERO], ...tabelas,
  }, {
    ...opcoes,
    rpcs: { internal_cron_secret: () => "segredo", mover_negocio: () => true, ia_atende: () => true, get_org_api_key: () => "re_chave", ...opcoes.rpcs },
  });
}
const doLog = (banco: ReturnType<typeof cenario>, id = "log") => banco.tabelas.automation_logs.find((l) => l.id === id)!;
const acoesDe = (l: Linha) => (l.result as { actions: Linha[] }).actions;
const moveu = (banco: ReturnType<typeof cenario>) => banco.pedidos.filter((p) => p.tabela === "rpc/mover_negocio").length;

const MOVER = { type: "move_deal", params: { stage_id: "e2" } };
const FEITO = { actions: [{ type: "move_deal", ok: true }] };

Deno.test("duas automações de etapa não ficam jogando o negócio de um lado para o outro", async () => {
  const banco = cenario({
    automations: [automacao([MOVER])],
    automation_logs: [naFila({ id: "n1", contact_id: "ana" }), naFila({ id: "n1" }, { id: "antes", status: "ok", result: FEITO, ran_at: haMinutos(2) })],
  });
  await rodar();
  assert.equal(moveu(banco), 0);
  assert.equal(doLog(banco).status, "ok");
  assert.equal((doLog(banco).result as Linha).skipped, "actions");
  assert.match(String(acoesDe(doLog(banco))[0].msg), /há menos de 10 minutos/);
});

for (const [caso, antes] of Object.entries({
  "o mesmo negócio, há mais de 10 minutos": naFila({ id: "n1" }, { id: "antes", status: "ok", result: FEITO, ran_at: haMinutos(11) }),
  "outro negócio, agora há pouco": naFila({ id: "n2" }, { id: "antes", status: "ok", result: FEITO, ran_at: haMinutos(2) }),
  "outra automação, agora há pouco": naFila({ id: "n1" }, { id: "antes", automation_id: "a2", status: "ok", result: FEITO, ran_at: haMinutos(2) }),
  "a tentativa de antes não tinha movido": naFila({ id: "n1" }, { id: "antes", status: "error", result: { actions: [{ type: "move_deal", ok: false }] }, ran_at: haMinutos(2) }),
  "a de antes também tinha sido pulada": naFila({ id: "n1" }, { id: "antes", status: "ok", result: { actions: [{ type: "move_deal", ok: true, pulada: true }] }, ran_at: haMinutos(2) }),
})) {
  Deno.test(`a automação move o negócio: ${caso}`, async () => {
    const banco = cenario({ automations: [automacao([MOVER])], automation_logs: [naFila({ id: "n1" }), antes] });
    await rodar();
    assert.equal(moveu(banco), 1);
    assert.deepEqual(doLog(banco).result, FEITO);
  });
}

Deno.test("a cadeia continua: a ação de mover é pulada e a tarefa da mesma regra é criada", async () => {
  const banco = cenario({
    automations: [automacao([MOVER, { type: "create_activity", params: { title: "Ligar" } }])],
    automation_logs: [naFila({ id: "n1" }), naFila({ id: "n1" }, { id: "antes", status: "ok", result: FEITO, ran_at: haMinutos(2) })],
  });
  await rodar();
  assert.equal(banco.gravados("activities").length, 1);
  // Uma ação rodou: não é "Pulada".
  assert.equal((doLog(banco).result as Linha).skipped, undefined);
});

const TAREFA = (params: Linha = {}) => ({ type: "create_activity", params: { title: "Ligar", ...params } });
const comTarefa = async (dados: Linha, tabelas: Record<string, Linha[]>, params: Linha = {}) => {
  const banco = cenario({ automations: [automacao([TAREFA(params)])], automation_logs: [naFila(dados)], ...tabelas });
  await rodar();
  return banco.gravados("activities")[0];
};

Deno.test("a tarefa fica com quem responde pelo negócio, senão com quem responde pelo contato", async () => {
  const doNegocio = { id: "n1", contact_id: "ana" };
  const tabelas = { deals: [{ ...NEGOCIO, owner_id: "bia" }], contacts: [{ ...ANA, owner_id: "caio" }] };
  assert.equal((await comTarefa(doNegocio, tabelas)).user_id, "bia");
  assert.equal((await comTarefa(doNegocio, { ...tabelas, deals: [NEGOCIO] })).user_id, "caio");
  assert.equal((await comTarefa(doNegocio, { deals: [NEGOCIO], contacts: [ANA] })).user_id, null);
});

Deno.test("a tarefa leva o prazo escolhido; sem escolha, fica sem prazo", async () => {
  const dia = (quando: unknown) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(quando as string | number));
  const evento = { id: "n1", contact_id: "ana" };
  assert.equal(dia((await comTarefa(evento, {}, { due_days: "0" })).due_date), dia(Date.now()));
  assert.equal(dia((await comTarefa(evento, {}, { due_days: "3" })).due_date), dia(Date.now() + 3 * 86_400_000));
  assert.equal((await comTarefa(evento, {})).due_date, null);
  assert.equal((await comTarefa(evento, {}, { due_days: "" })).due_date, null);
});

Deno.test("o aviso vai ao dono do negócio; sem dono nenhum, aos administradores", async () => {
  const avisar = async (deals: Linha[]) => {
    const banco = cenario({
      automations: [automacao([{ type: "notify_agent", params: { message: "Confira" } }])], automation_logs: [naFila({ id: "n1", contact_id: "ana" })], deals,
    }, { rpcs: { create_notification: () => null, notify_org_admins: () => null } });
    await rodar();
    return banco.pedidos.filter((p) => /notif/.test(p.tabela)).map((p) => [p.tabela, (p.corpo as Linha).p_user, (p.corpo as Linha).p_entity_type, (p.corpo as Linha).p_entity_id]);
  };
  assert.deepEqual(await avisar([{ ...NEGOCIO, owner_id: "bia" }]), [["rpc/create_notification", "bia", "deal", "n1"]]);
  assert.deepEqual(await avisar([NEGOCIO]), [["rpc/notify_org_admins", undefined, "contact", "ana"]]);
});

const MENSAGEM = { type: "send_whatsapp", params: { message: "Oi, {{contact.first_name}}. Já te respondo." } };
const TEXTO = "Oi, Ana. Já te respondo.";
const CONVERSA = { id: "c1", org_id: "org-1", contact_id: "ana", phone_number: "5511987654321", channel: "whatsapp", channel_account_id: "conta-1", provider: "evolution", status: "human_takeover" };
const agendada = (extra: Linha): Linha => ({ id: "m1", conversation_id: "c1", message: TEXTO, ...extra });
const recebeu = (mensagens: Linha[], opcoes = {}) => cenario({
  automations: [automacao([MENSAGEM], { trigger: { type: "message_received" } })],
  automation_logs: [naFila({ conversation_id: "c1" })],
  conversations: [CONVERSA], scheduled_messages: mensagens,
}, opcoes);

Deno.test("a mesma mensagem não vai de novo na mesma hora: do outro lado pode haver outra resposta automática", async () => {
  const banco = recebeu([agendada({ status: "sent", scheduled_at: haMinutos(5) })]);
  await rodar();
  assert.equal(banco.gravados("scheduled_messages").length, 0);
  assert.match(String(acoesDe(doLog(banco))[0].msg), /há menos de 1 hora/);
});

Deno.test("a mesma mensagem ainda na fila não entra duas vezes, nem com a fila parada há horas", async () => {
  const banco = recebeu([agendada({ status: "pending", scheduled_at: haMinutos(180) }), agendada({ id: "m2", status: "sent", scheduled_at: haMinutos(170) })]);
  await rodar();
  assert.equal(banco.gravados("scheduled_messages").length, 0);
});

Deno.test("a mesma mensagem saindo agora também não entra de novo", async () => {
  const banco = recebeu([agendada({ status: "sending", scheduled_at: haMinutos(1) })]);
  await rodar();
  assert.equal(banco.gravados("scheduled_messages").length, 0);
});

Deno.test("a execução que morreu no meio vira erro no histórico, sem repetir, e a que ainda roda fica quieta", async () => {
  const banco = cenario({
    automations: [automacao([MOVER])],
    automation_logs: [
      naFila({ id: "n1" }, { id: "morta", status: "processing", ran_at: haMinutos(11) }),
      naFila({ id: "n1" }, { id: "rodando", status: "processing", ran_at: haMinutos(2) }),
    ],
  });
  await rodar();
  assert.deepEqual(["morta", "rodando"].map((id) => doLog(banco, id).status), ["error", "processing"]);
  assert.equal(moveu(banco), 0);
});

for (const [caso, antes] of Object.entries({
  "nunca foi": [],
  "foi há mais de uma hora": [agendada({ status: "sent", scheduled_at: haMinutos(61) })],
  "a de antes falhou": [agendada({ status: "failed", scheduled_at: haMinutos(5) })],
  "a de antes era outro texto": [agendada({ message: "Bom dia", status: "sent", scheduled_at: haMinutos(5) })],
})) {
  Deno.test(`a mensagem da automação entra na fila: ${caso}`, async () => {
    const banco = recebeu(antes);
    await rodar();
    assert.deepEqual(banco.gravados("scheduled_messages").map((m) => m.message), [TEXTO]);
    assert.match(String(acoesDe(doLog(banco))[0].msg), /sai em até 1 minuto pelo número "Vendas"/);
  });
}

const MODELO = { id: "modelo", org_id: "org-1", subject: "Bem-vinda", body_html: "<p>Oi</p>" };
const EMAIL = { type: "send_email", params: { template_id: "modelo" } };
const porEmail = (contato: Linha) => cenario({
  automations: [automacao([EMAIL], { trigger: { type: "contact_created" } })],
  automation_logs: [naFila({ id: "ana" })],
  contacts: [{ ...ANA, ...contato }], email_templates: [MODELO],
  email_settings: [{ org_id: "org-1", provider: "resend", from_name: "Empresa", from_email: "contato@empresa.com" }],
}, { rede: () => new Response(JSON.stringify({ id: "re_1" }), { status: 200, headers: { "Content-Type": "application/json" } }) });

Deno.test("contato de demonstração não recebe e-mail: o domínio inventado pode ser de alguém", async () => {
  const banco = porEmail({ is_demo: true });
  await rodar();
  assert.equal(banco.foraDoBanco.length, 0);
  assert.equal((doLog(banco).result as Linha).skipped, "actions");
});

Deno.test("contato juntado a outro não recebe e-mail", async () => {
  const banco = porEmail({ merged_into_id: "bia" });
  await rodar();
  assert.equal(banco.foraDoBanco.length, 0);
});

Deno.test("contato de verdade recebe", async () => {
  const banco = porEmail({});
  await rodar();
  assert.equal(banco.foraDoBanco.length, 1, JSON.stringify(doLog(banco)));
  assert.deepEqual(doLog(banco).result, { actions: [{ type: "send_email", ok: true }] });
});

Deno.test("a falha do banco fica no log da function; o histórico leva uma frase", async () => {
  const banco = cenario({
    automations: [automacao([{ type: "create_activity", params: { title: "Ligar" } }])], automation_logs: [naFila({ id: "n1" })],
  }, { falhar: (p) => (p.tabela === "activities" ? { code: "42501", message: "new row violates row-level security policy" } : null) });
  await rodar();
  assert.equal(doLog(banco).status, "error");
  assert.equal(doLog(banco).error_msg, "create_activity: não foi possível criar a tarefa");
});

for (const gatilho of ["deal_stage_changed", "deal_won", "deal_lost"]) {
  Deno.test(`a tag vai no contato do negócio, que é onde a tela mostra: ${gatilho}`, async () => {
    const banco = cenario({
      automations: [automacao([{ type: "add_tag", params: { tag_id: "t1" } }, { type: "create_activity", params: { title: "Agradecer" } }], { trigger: { type: gatilho } })],
      automation_logs: [naFila({ id: "n1", contact_id: "ana" })],
      tags: [{ id: "t1", org_id: "org-1" }], contact_tags: [], deal_tags: [],
    });
    await rodar();
    assert.deepEqual(banco.gravados("contact_tags"), [{ contact_id: "ana", tag_id: "t1" }]);
    assert.equal(banco.gravados("deal_tags").length, 0);
    const [tarefa] = banco.gravados("activities") as Linha[];
    assert.deepEqual([tarefa.deal_id, tarefa.contact_id], ["n1", "ana"]);
  });
}
