// deno test --allow-env --allow-read supabase/functions/erp-webhook/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const enviar = (corpo: unknown) => chamar(corpo, { "x-erp-token": "token" });

const comErp = (tabelas: Record<string, Linha[]> = {}, opcoes: Parameters<typeof usarBanco>[1] = {}) =>
  usarBanco({
    erp_integration_configs: [{ org_id: "org-1", is_active: true, inbound_token: "token", inbound_event_handlers: {} }],
    erp_webhook_logs: [],
    contacts: [{ id: "joao", org_id: "org-1", email: "joao@email.com", merged_into_id: null, created_at: "2026-01-01T00:00:00Z" }],
    deals: [
      { id: "antigo", org_id: "org-1", contact_id: "joao", status: "open", created_at: "2026-02-01T00:00:00Z" },
      { id: "novo", org_id: "org-1", contact_id: "joao", status: "open", created_at: "2026-03-01T00:00:00Z" },
    ],
    pipelines: [{ id: "p1", org_id: "org-1", is_default: true }],
    pipeline_stages: [{ id: "e1", org_id: "org-1", pipeline_id: "p1", order: 1, win_probability: 10 }],
    ...tabelas,
  }, opcoes);
const situacoes = (banco: ReturnType<typeof comErp>) => Object.fromEntries(banco.tabelas.deals.map((d) => [d.id, d.status]));
const FATURADO = { event: "pedido_faturado", pedido_id: "PED-001", cliente_email: "joao@email.com" };

Deno.test("o ERP repete o pedido faturado: o outro negócio do cliente continua em aberto", async () => {
  const banco = comErp();
  assert.equal((await enviar(FATURADO)).corpo.deal_id, "novo");
  const repetida = await enviar(FATURADO);
  assert.equal(repetida.status, 200);
  assert.equal(repetida.corpo.duplicate, true);
  assert.deepEqual(situacoes(banco), { antigo: "open", novo: "won" });
  // As duas chamadas ficam no registro, e a repetida diz por que nada mudou.
  assert.deepEqual(banco.tabelas.erp_webhook_logs.map((l) => [l.status, l.error_msg]), [
    ["success", null], ["success", "Este pedido já tinha chegado. Nada mudou."],
  ]);
});

Deno.test("outro pedido do mesmo cliente vale", async () => {
  const banco = comErp();
  await enviar(FATURADO);
  await enviar({ ...FATURADO, pedido_id: "PED-002" });
  assert.deepEqual(situacoes(banco), { antigo: "won", novo: "won" });
});

Deno.test("a oportunidade repetida não cria dois negócios; sem pedido_id, cada chamada é uma", async () => {
  const banco = comErp({ deals: [] });
  const oportunidade = { event: "nova_oportunidade", pedido_id: 77, titulo: "Renovação", valor: 100 };
  await enviar(oportunidade);
  await enviar(oportunidade);
  assert.equal(banco.tabelas.deals.length, 1);
  for (const pedido_id of [undefined, undefined, "", ""]) await enviar({ ...oportunidade, pedido_id });
  assert.equal(banco.tabelas.deals.length, 5);
});

Deno.test("o mesmo pedido_id noutro evento, noutra empresa ou que falhou antes não conta como repetido", async () => {
  const antes = (extra: Linha) => ({ org_id: "org-1", direction: "inbound", event_type: "pedido_faturado", status: "success", payload: { pedido_id: "PED-001" }, ...extra });
  const banco = comErp({ erp_webhook_logs: [antes({ event_type: "nova_oportunidade" }), antes({ org_id: "org-2" }), antes({ status: "failed" })] });
  assert.equal((await enviar(FATURADO)).corpo.duplicate, undefined);
  assert.equal(situacoes(banco).novo, "won");
});

Deno.test("o e-mail com maiúscula acha o contato, e o que foi juntado a outro não conta", async () => {
  const banco = comErp({
    contacts: [
      { id: "juntado", org_id: "org-1", email: "joao@email.com", merged_into_id: "joao", created_at: "2025-01-01T00:00:00Z" },
      { id: "joao", org_id: "org-1", email: "Joao@Email.com", merged_into_id: null, created_at: "2026-01-01T00:00:00Z" },
    ],
  });
  const r = await enviar({ ...FATURADO, cliente_email: " JOAO@email.com " });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(situacoes(banco).novo, "won");
});

for (const [caso, corpo, frase] of [
  ["contato que não existe", { ...FATURADO, cliente_email: "outro@email.com" }, "Contato não encontrado para outro@email.com."],
  ["sem e-mail", { event: "cliente_inadimplente" }, "Contato não encontrado para (sem e-mail)."],
  ["valor que não dá para entender", { event: "nova_oportunidade", valor: "abc" }, 'Não entendi o valor "abc". Escreva só o número, como 1.500,50.'],
] as const) {
  Deno.test(`${caso}: 422 com a frase, que também fica no registro`, async () => {
    const banco = comErp();
    const r = await enviar(corpo);
    assert.deepEqual([r.status, r.corpo.error], [422, frase]);
    assert.deepEqual(banco.gravados("erp_webhook_logs").map((l) => l.error_msg), [frase]);
  });
}

const ESTOQUE = { event: "estoque_atualizado", produto_nome: "Consultoria", quantidade: 8 };
for (const [tabela, metodo, corpo] of [
  ["contacts", "GET", FATURADO], ["erp_webhook_logs", "GET", FATURADO], ["deals", "GET", FATURADO], ["deals", "PATCH", FATURADO], ["products", "GET", ESTOQUE],
] as const) {
  Deno.test(`o banco falhou em ${tabela} (${metodo}): 500 com a frase, sem a mensagem crua, e nada de "não encontrado"`, async () => {
    const banco = comErp({}, { falhar: (p) => (p.tabela === tabela && p.metodo === metodo ? { code: "57014", message: "canceling statement: deals_pkey" } : null) });
    const r = await enviar(corpo);
    assert.deepEqual([r.status, r.corpo.error], [500, "Não deu para concluir agora. Tente de novo em instantes."]);
    assert.ok(!JSON.stringify(banco.gravados("erp_webhook_logs")).includes("deals_pkey"));
  });
}
