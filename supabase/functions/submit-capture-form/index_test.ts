// deno test --allow-env --allow-read supabase/functions/submit-capture-form/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";
import { telefonesIguais } from "../_shared/telefone.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "org-1";
const FORM: Linha = {
  id: "f1", org_id: ORG, slug: "site", name: "Site", is_active: true, target_pipeline_id: "p1", target_stage_id: "e1", automation_id: null,
  source_default: "site", success_message: "Valeu!", redirect_url: null, consent_text: null, theme: {},
  fields: [
    { key: "name", label: "Nome", type: "text", required: true },
    { key: "email", label: "E-mail", type: "email", required: false },
    { key: "phone", label: "Telefone", type: "phone", required: false },
    { key: "interesse", label: "Interesse", type: "text", required: false },
  ],
};
const contato = (extra: Linha): Linha => ({
  id: "c1", org_id: ORG, first_name: "Ana", last_name: "Lima", email: null, phone: null, whatsapp_phone: null, merged_into_id: null,
  source: "whatsapp", custom_fields: {}, ...extra,
});

function cenario(contatos: Linha[] = [], opcoes: Parameters<typeof usarBanco>[1] = {}, negocios: Linha[] = []) {
  const tabelas: Record<string, Linha[]> = { capture_forms: [FORM], contacts: contatos, deals: negocios };
  return usarBanco(tabelas, {
    ...opcoes,
    rpcs: {
      reservar_pedido_de_token: () => true,
      registrar_envio_formulario: () => null,
      // Como no banco: quem já tem uma campanha fica com a dela.
      registrar_origem_do_contato: ({ p_contact, p_campos }) => {
        const c = tabelas.contacts.find((l) => l.id === p_contact)!;
        const campos = (c.custom_fields ?? {}) as Linha;
        if (Object.keys(campos).some((k) => k.startsWith("utm_"))) return false;
        c.custom_fields = { ...campos, ...(p_campos as Linha) };
        return true;
      },
      achar_contato_pelo_telefone: ({ p_telefone }) => {
        const c = tabelas.contacts.find((l) => [l.whatsapp_phone, l.phone].some((t) => telefonesIguais(t as string, p_telefone as string)));
        return c ? { id: c.id, avatar_synced_at: null } : null;
      },
      ...opcoes.rpcs,
    },
  });
}
const enviar = (values: Linha, mais: Linha = {}) => chamar({ action: "submit", slug: "site", values, ...mais });

Deno.test("quem já chamou no WhatsApp preenche o formulário: continua um contato só, com o e-mail e as respostas", async () => {
  const banco = cenario([contato({ whatsapp_phone: "551187654321", custom_fields: { cidade: "Recife" } })]);
  const r = await enviar({ name: "Ana de Lima", email: "ana@exemplo.com.br", phone: "(11) 98765-4321", interesse: "Plano anual" });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(banco.tabelas.contacts.length, 1);
  const [c] = banco.tabelas.contacts;
  assert.equal(c.email, "ana@exemplo.com.br");
  assert.deepEqual(c.custom_fields, { cidade: "Recife", interesse: "Plano anual" });
  // O nome que a equipe tem e a origem do primeiro contato ficam; o telefone é o mesmo do WhatsApp.
  assert.deepEqual([c.first_name, c.last_name, c.source, c.phone], ["Ana", "Lima", "whatsapp", null]);
  assert.equal(banco.tabelas.deals[0].contact_id, "c1");
});

Deno.test("sem e-mail no formulário, o segundo envio não abre outro contato nem outro negócio", async () => {
  const banco = cenario();
  await enviar({ name: "Beto Reis", phone: "(11) 98765-4321", interesse: "Plano mensal" });
  banco.tabelas.deals[0].status = "open"; // o padrão da coluna, que é o banco de verdade que põe
  await enviar({ name: "Beto Reis", phone: "11 98765 4321", interesse: "" });
  assert.equal(banco.tabelas.contacts.length, 1);
  assert.equal(banco.tabelas.deals.length, 1);
  assert.equal((banco.tabelas.contacts[0].custom_fields as Linha).interesse, "Plano mensal", "campo em branco não apaga a resposta anterior");
  assert.equal(banco.gravados("tracking_events").length, 2);
});

Deno.test("o contato que só tinha o número no lugar do nome passa a ter nome", async () => {
  const banco = cenario([contato({ first_name: "5511987654321", last_name: null, whatsapp_phone: "5511987654321" })]);
  await enviar({ name: "Caio Souza Prado", phone: "(11) 98765-4321" });
  assert.deepEqual([banco.tabelas.contacts[0].first_name, banco.tabelas.contacts[0].last_name], ["Caio", "Souza Prado"]);
});

Deno.test("mesmo telefone com outro e-mail: podem ser duas pessoas, e o cadastro da primeira não muda", async () => {
  const banco = cenario([contato({ email: "ana@exemplo.com.br", whatsapp_phone: "5511987654321" })]);
  const r = await enviar({ name: "Davi Lima", email: "davi@exemplo.com.br", phone: "(11) 98765-4321" });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.deepEqual(banco.tabelas.contacts.map((c) => c.email), ["ana@exemplo.com.br", "davi@exemplo.com.br"]);
});

Deno.test("dois envios do mesmo e-mail ao mesmo tempo: o que perde a corrida completa o contato do outro", async () => {
  const banco: ReturnType<typeof cenario> = cenario([], {
    falhar: (p) => {
      if (p.tabela !== "contacts" || p.metodo !== "POST" || banco.tabelas.contacts.length > 0) return null;
      banco.tabelas.contacts.push(contato({ email: "Ana@exemplo.com.br" }));
      return { code: "23505", message: "duplicate key value violates unique constraint" };
    },
  });
  const r = await enviar({ name: "Ana Lima", email: "ana@exemplo.com.br", phone: "(11) 98765-4321" });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.deepEqual(banco.tabelas.contacts.map((c) => c.phone), ["(11) 98765-4321"]);
});

Deno.test("a falha do banco não aparece para quem preenche", async () => {
  for (const tabela of ["capture_forms", "contacts", "deals"]) {
    cenario([], { falhar: (p) => (p.tabela === tabela ? { code: "42501", message: `permission denied for table ${tabela}` } : null) });
    const r = await enviar({ name: "Ana Lima", email: "ana@exemplo.com.br" });
    assert.equal(r.status, 500);
    assert.equal(r.corpo.error, "Não foi possível enviar agora. Tente de novo em alguns minutos.", tabela);
  }
});

const automacao = (id: string, extra: Linha = {}): Linha => ({ id, org_id: ORG, is_active: true, trigger: { type: "form_submitted" }, ...extra });
async function filaDoEnvio(automacoes: Linha[], formularios: Linha[], opcoes: Parameters<typeof usarBanco>[1] = {}) {
  const banco = cenario([], opcoes);
  banco.tabelas.capture_forms = formularios;
  banco.tabelas.automations = automacoes;
  assert.equal((await enviar({ name: "Ana", email: "ana@exemplo.com.br" })).status, 200);
  return banco.gravados("automation_logs");
}

Deno.test("só a automação de \"Formulário enviado\" ligada roda no envio", async () => {
  const fila = async (a: Linha) => (await filaDoEnvio([a], [{ ...FORM, automation_id: "a1" }])).length;
  assert.equal(await fila(automacao("a1")), 1);
  assert.equal(await fila(automacao("a1", { trigger: { type: "contact_created" } })), 0);
  assert.equal(await fila(automacao("a1", { is_active: false })), 0);
  assert.equal(await fila(automacao("a1", { org_id: "outra" })), 0);
});

Deno.test("a automação que nenhum formulário escolheu roda em todos; a de outro formulário, não", async () => {
  const automacoes = [automacao("minha"), automacao("de-todos"), automacao("do-outro")];
  const formularios = [{ ...FORM, automation_id: "minha" }, { ...FORM, id: "f2", slug: "outro", automation_id: "do-outro" }];
  const fila = await filaDoEnvio(automacoes, formularios);
  assert.deepEqual(fila.map((l) => l.automation_id).sort(), ["de-todos", "minha"]);
  // Cada uma leva o contato, o negócio e o formulário do envio.
  for (const l of fila) {
    const dados = l.trigger_data as Linha;
    assert.deepEqual([l.status, dados.email, dados.form_id, dados.contact_id !== undefined, dados.deal_id !== undefined], ["queued", "ana@exemplo.com.br", "f1", true, true]);
  }
});

Deno.test("sem saber o que os outros formulários escolheram, roda só a deste; o envio entra do mesmo jeito", async () => {
  const fila = await filaDoEnvio([automacao("minha"), automacao("do-outro")], [{ ...FORM, automation_id: "minha" }], {
    falhar: (p) => (p.tabela === "capture_forms" && p.params.has("automation_id") ? { code: "57014", message: "tempo esgotado" } : null),
  });
  assert.deepEqual(fila.map((l) => l.automation_id), ["minha"]);
});

const DO_ANUNCIO = { utm_source: "Facebook", utm_campaign: "Outono", page_url: "https://site.com/lp" };
const CAMPANHA = { utm_source: "Facebook", utm_campaign: "Outono", landing_page: "https://site.com/lp" };
const camposDe = (banco: ReturnType<typeof cenario>) => banco.tabelas.contacts[0].custom_fields;

Deno.test("o contato novo nasce com a campanha do endereço e com as respostas", async () => {
  const banco = cenario();
  await enviar({ name: "Ana Lima", email: "ana@exemplo.com.br", interesse: "Plano anual" }, { tracking: DO_ANUNCIO });
  assert.deepEqual(camposDe(banco), { interesse: "Plano anual", ...CAMPANHA });
  assert.equal(banco.tabelas.contacts[0].source, "facebook");
});

Deno.test("quem já estava no CRM ganha a campanha uma vez só, e a origem dele não muda", async () => {
  const banco = cenario([contato({ email: "ana@exemplo.com.br" })]);
  await enviar({ name: "Ana", email: "ana@exemplo.com.br" }, { tracking: DO_ANUNCIO });
  assert.deepEqual([camposDe(banco), banco.tabelas.contacts[0].source], [{ interesse: "", ...CAMPANHA }, "whatsapp"]);
  await enviar({ name: "Ana", email: "ana@exemplo.com.br" }, { tracking: { utm_source: "google", utm_campaign: "Inverno" } });
  assert.deepEqual(camposDe(banco), { interesse: "", ...CAMPANHA });
  // Cada envio continua guardado com a campanha dele.
  assert.deepEqual(banco.gravados("tracking_events").map((e) => (e.meta as Linha).utm_campaign), ["Outono", "Inverno"]);
});

Deno.test("a campanha fixa do campo oculto vale para quem chega sem nenhuma no endereço", async () => {
  const comOculto = { ...FORM, fields: [...(FORM.fields as Linha[]), { key: "utm_campaign", label: "Campanha", type: "hidden", value: "Feira 2026" }] };
  for (const [tracking, esperada] of [[{}, "Feira 2026"], [DO_ANUNCIO, "Outono"]] as const) {
    const banco = cenario();
    banco.tabelas.capture_forms = [comOculto];
    await enviar({ name: "Ana", email: "ana@exemplo.com.br" }, { tracking });
    assert.equal((camposDe(banco) as Linha).utm_campaign, esperada);
  }
});

Deno.test("a automação do formulário recebe o contato já com a campanha", async () => {
  const banco = cenario([contato({ email: "ana@exemplo.com.br" })]);
  banco.tabelas.automations = [automacao("a1")];
  await enviar({ name: "Ana", email: "ana@exemplo.com.br" }, { tracking: DO_ANUNCIO });
  const [fila] = banco.gravados("automation_logs");
  assert.equal(((fila.trigger_data as Linha).custom_fields as Linha).utm_campaign, "Outono");
});
