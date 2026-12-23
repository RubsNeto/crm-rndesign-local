// deno test --allow-env --allow-read supabase/functions/campaign-dispatcher/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "org-1";
const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
const ler = (pedidos: Request[], trecho: string) => pedidos.filter((p) => p.url.includes(trecho));

/** Um número da API oficial: o endereço do envio traz o id dele. */
const numero = (id: string, created_at: string, extra: Linha = {}): Linha => ({
  id, org_id: ORG, provider: "meta_official", channel: "whatsapp", label: id, role: "ativo", is_active: true, created_at,
  meta: { phone_number_id: `fone-${id}`, access_token: "token", business_account_id: `waba-${id}`, is_active: true }, ...extra,
});
const ANTIGO = numero("antigo", "2026-01-01T00:00:00Z");
const NOVO = numero("novo", "2026-06-01T00:00:00Z");
const campanha = (extra: Linha = {}): Linha => ({
  id: "c1", org_id: ORG, name: "Promo", status: "draft", channel: "whatsapp", provider: "meta_official", channel_account_id: "antigo",
  message_template: "Olá {{nome}}", variables: [], template_name: null, template_language: null, sent_count: 0, ...extra,
});
const pessoa = (id: string, extra: Linha = {}): Linha =>
  ({ id, destino: "5511987654321", first_name: "Ana", last_name: null, email: null, telefone: null, empresa: null, ...extra });

interface Cenario {
  contas?: Linha[];
  campanha?: Linha;
  fila?: Linha[];
  modelos?: Linha[];
  ehAdmin?: boolean;
  /** O que o banco devolve ao reservar; vazio: outra rodada já está com ela. */
  reservada?: Linha[];
}
function cenario({ contas = [ANTIGO, NOVO], campanha: c = campanha(), fila = [pessoa("d1")], modelos = [], ehAdmin = true, reservada }: Cenario = {}) {
  const naFila = [...fila];
  let vezes = 0;
  return usarBanco({
    profiles: [{ id: "u1", org_id: ORG, is_active: true, is_approved: true }],
    channel_accounts: contas.map((x) => ({ ...x })),
    campaigns: [c],
    campaign_recipients: fila.map((d) => ({ id: d.id, status: "pending" })),
  }, {
    rpcs: {
      internal_cron_secret: () => "segredo",
      has_role: () => ehAdmin,
      reservar_campanha: () => (vezes++ === 0 ? reservada ?? [Object.assign(c, { status: "sending" })] : []),
      reservar_destinatarios: () => naFila.splice(0, 40),
      registrar_envio_do_crm: () => null,
      disparos_nas_conversas: () => null,
      fechar_rodada: () => null,
      notify_org_admins: () => null,
    },
    rede: (url) =>
      url.includes("/auth/v1/user") ? responder({ id: "u1", aud: "authenticated" })
        : url.includes("/message_templates") ? responder({ data: modelos })
        : responder({ messages: [{ id: `wamid-${++vezes}` }] }),
  });
}
const clicar = () => chamar({ campaign_id: "c1" }, { Authorization: "Bearer sessao" });
const doAgendamento = () => chamar({}, { "x-cron-secret": "segredo" });
const rpc = (banco: ReturnType<typeof cenario>, nome: string) => banco.pedidos.filter((p) => p.tabela === `rpc/${nome}`).map((p) => p.corpo as Linha);

Deno.test("sai pelo número escolhido ao criar, e não pelo mais recente", async () => {
  const banco = cenario();
  const r = await clicar();
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const [envio] = ler(banco.foraDoBanco, "/messages");
  assert.match(envio.url, /\/fone-antigo\/messages$/);
  assert.equal((await envio.json()).text.body, "Olá Ana");
  assert.equal(banco.gravados("campaign_recipients", "PATCH")[0].channel_account_id, "antigo");
  assert.equal(rpc(banco, "fechar_rodada")[0].p_motivo, null);
});

Deno.test("campanha criada antes de existir a escolha: sai pelo número ativo mais recente", async () => {
  const banco = cenario({ campanha: campanha({ channel_account_id: null }) });
  await clicar();
  assert.match(ler(banco.foraDoBanco, "/messages")[0].url, /\/fone-novo\/messages$/);
});

for (const [caso, extra] of [["foi desligado", { is_active: false }], ["passou a só responder", { role: "passivo" }]] as const) {
  Deno.test(`o número escolhido ${caso}: nada sai por outro, e a pessoa sabe o que mudar`, async () => {
    const banco = cenario({ contas: [{ ...ANTIGO, ...extra }, NOVO] });
    const r = await clicar();
    assert.equal(r.status, 400);
    assert.match(String(r.corpo.error), /desligado ou passou a só responder.*Configurações > Canais/);
    assert.equal(ler(banco.foraDoBanco, "/messages").length, 0);
    assert.equal(rpc(banco, "reservar_campanha").length, 0);
  });
}

Deno.test("agendada com o número desligado: pausa com o motivo e avisa os administradores, sem gastar a lista", async () => {
  const banco = cenario({ contas: [NOVO], campanha: campanha({ status: "scheduled" }) });
  assert.deepEqual((await doAgendamento()).corpo, { ok: true, campanhas: 1, enviadas: 0, falharam: 0 });
  assert.match(String(rpc(banco, "fechar_rodada")[0].p_motivo), /número desta campanha foi desligado/);
  const [aviso] = rpc(banco, "notify_org_admins");
  assert.deepEqual([aviso.p_event_type, aviso.p_entity_type, aviso.p_entity_id], ["campanha_pausada", "campaign", "c1"]);
  assert.equal(rpc(banco, "reservar_destinatarios").length, 0);
});

Deno.test("com modelo: cada um recebe o seu dado, e quem não tem o dado fica com o motivo", async () => {
  const modelos = [{ name: "oferta", language: "pt_BR", status: "APPROVED", components: [{ type: "BODY", text: "Oi {{1}}, cupom {{2}}" }] }];
  const banco = cenario({
    modelos,
    campanha: campanha({ template_name: "oferta", template_language: "pt_BR", variables: [{ fonte: "nome", valor: "" }, { fonte: "fixo", valor: "DEZ" }] }),
    fila: [pessoa("d1"), pessoa("d2", { first_name: null }), pessoa("d3", { first_name: "Beto", destino: "5511912345678" })],
  });
  await clicar();
  assert.equal(ler(banco.foraDoBanco, "/waba-antigo/message_templates").length, 1, "o modelo é lido uma vez, no número da campanha");
  const envios = await Promise.all(ler(banco.foraDoBanco, "/messages").map((p) => p.json()));
  const nomes = envios.map((e) => e.template.components[0].parameters.map((x: { text: string }) => x.text)).sort();
  assert.deepEqual(nomes, [["Ana", "DEZ"], ["Beto", "DEZ"]]);
  const linhas = Object.fromEntries(banco.tabelas.campaign_recipients.map((l) => [l.id, l]));
  assert.deepEqual([linhas.d1.status, linhas.d1.sent_content], ["sent", "Oi Ana, cupom DEZ"]);
  assert.deepEqual([linhas.d2.status, linhas.d2.error_msg], ["failed", "O contato está sem nome, e o modelo usa esse dado."]);
});

Deno.test("modelo que mudou de quantidade de variáveis: para antes de gastar a lista", async () => {
  const banco = cenario({
    modelos: [{ name: "oferta", language: "pt_BR", status: "APPROVED", components: [{ type: "BODY", text: "Oi {{1}}, {{2}} e {{3}}" }] }],
    campanha: campanha({ template_name: "oferta", template_language: "pt_BR", variables: [{ fonte: "nome", valor: "" }] }),
  });
  const r = await clicar();
  assert.deepEqual([r.status, r.corpo.error], [400, "O modelo pede 3 variáveis, mas recebeu 1."]);
  assert.equal(rpc(banco, "reservar_destinatarios").length, 0);
});

Deno.test("dois cliques: o segundo sabe que ela já está saindo", async () => {
  const banco = cenario({ campanha: campanha({ status: "sending" }), reservada: [] });
  const r = await clicar();
  assert.deepEqual([r.status, r.corpo.error], [409, "Esta campanha já está sendo enviada."]);
  assert.equal(ler(banco.foraDoBanco, "/messages").length, 0);
});

Deno.test("quem não é administrador não dispara, e a campanha de outra empresa não existe para esta", async () => {
  cenario({ ehAdmin: false });
  assert.equal((await clicar()).status, 403);
  cenario({ campanha: campanha({ org_id: "outra" }) });
  assert.equal((await clicar()).status, 404);
});
