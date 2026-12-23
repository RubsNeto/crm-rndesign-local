// deno test --allow-env --allow-read supabase/functions/erp-outbound/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const rodar = () => chamar({}, { "x-cron-secret": "segredo" });
const haMinutos = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const ENDERECO = "https://erp.cliente.com/webhook";

const configuracao = (org = "org-1", extra: Linha = {}): Linha => ({
  org_id: org, is_active: true, outbound_url: ENDERECO, outbound_auth_type: "none", outbound_auth_config: {}, outbound_field_mappings: {}, ...extra,
});
const evento = (id: string, extra: Linha = {}): Linha => ({
  id, org_id: "org-1", direction: "outbound", event_type: "deal_ganho", payload: { "deal.id": id }, status: "pending", error_msg: null, created_at: haMinutos(1), ...extra,
});
const http = (status: number) => () => new Response("", { status });

function cenario(logs: Linha[], rede: (url: string, pedido: Request) => Response | Promise<Response>, configs = [configuracao()], opcoes: Parameters<typeof usarBanco>[1] = {}) {
  return usarBanco({ erp_webhook_logs: logs, erp_integration_configs: configs }, { ...opcoes, rede, rpcs: { internal_cron_secret: () => "segredo" } });
}
type Banco = ReturnType<typeof cenario>;
const situacao = (banco: Banco, id: string) => {
  const { status, error_msg } = banco.tabelas.erp_webhook_logs.find((l) => l.id === id)!;
  return [status, error_msg];
};
const enviados = (banco: Banco) => banco.foraDoBanco.map((p) => p.headers.get("X-FlowCRM-Delivery"));

Deno.test("o ERP respondeu 500: o evento volta para a fila e sai na próxima vez, com o mesmo id", async () => {
  let status = 500;
  const banco = cenario([evento("e1", { created_at: haMinutos(0) })], () => new Response("", { status }));
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["pending", "Tentativa 1 de 6: HTTP 500"]);

  // Antes de um minuto ele ainda espera.
  await rodar();
  assert.equal(banco.foraDoBanco.length, 1);

  status = 200;
  banco.tabelas.erp_webhook_logs[0].created_at = haMinutos(1);
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["success", null]);
  assert.deepEqual(enviados(banco), ["e1", "e1"]);
});

Deno.test("a sexta falha encerra o evento", async () => {
  const banco = cenario([evento("e1", { created_at: haMinutos(900), error_msg: "Tentativa 5 de 6: HTTP 500" })], http(503));
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["failed", "Tentativa 6 de 6: HTTP 503"]);
});

Deno.test("duas execuções ao mesmo tempo: o ERP recebe o pedido uma vez só", async () => {
  const banco = cenario([evento("e1")], async () => {
    await new Promise((ok) => setTimeout(ok, 20));
    return new Response("", { status: 200 });
  });
  await Promise.all([rodar(), rodar()]);
  assert.deepEqual(enviados(banco), ["e1"]);
  assert.deepEqual(situacao(banco, "e1"), ["success", null]);
});

Deno.test("a execução que cai no meio deixa o evento dizendo que não terminou, sem repetir sozinha", async () => {
  let durante: unknown[] = [];
  const banco = cenario([evento("e1")], () => {
    durante = situacao(banco, "e1");
    return new Response("", { status: 200 });
  });
  await rodar();
  assert.deepEqual(durante, ["failed", "O envio começou e não terminou. Confira no ERP se ele chegou."]);
});

Deno.test("o ERP não atende: os outros eventos dele esperam a próxima rodada sem gastar tentativa, e as outras empresas seguem", async () => {
  const banco = cenario(
    [evento("e1", { created_at: haMinutos(5) }), evento("e2", { created_at: haMinutos(4) }), evento("e3", { org_id: "org-2", created_at: haMinutos(3) })],
    (url) => { if (url === ENDERECO) throw new TypeError("connection refused"); return new Response("", { status: 200 }); },
    [configuracao(), configuracao("org-2", { outbound_url: "https://outro.erp.com/x" })],
  );
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["pending", "Tentativa 1 de 6: falha de rede ao chamar o destino"]);
  assert.deepEqual(situacao(banco, "e2"), ["pending", null]);
  assert.deepEqual(situacao(banco, "e3"), ["success", null]);
});

Deno.test("um evento que o ERP recusa não segura os outros", async () => {
  const banco = cenario([evento("e1", { created_at: haMinutos(5) }), evento("e2")], async (_url, pedido) =>
    new Response("", { status: (await pedido.json())["deal.id"] === "e1" ? 422 : 200 }));
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["pending", "Tentativa 1 de 6: HTTP 422"]);
  assert.deepEqual(situacao(banco, "e2"), ["success", null]);
});

Deno.test("muitos eventos esperando nova tentativa não escondem o evento novo", async () => {
  const parados = Array.from({ length: 60 }, (_, i) => evento(`p${i}`, { created_at: haMinutos(200), error_msg: "Tentativa 5 de 6: HTTP 500" }));
  const banco = cenario([...parados, evento("novo")], http(200));
  await rodar();
  assert.deepEqual(enviados(banco), ["novo"]);
});

Deno.test("endereço que a regra de rede recusa para na primeira: repetir não adianta", async () => {
  const banco = cenario([evento("e1")], http(200), [configuracao("org-1", { outbound_url: "http://erp.cliente.com" })]);
  await rodar();
  const [status, motivo] = situacao(banco, "e1");
  assert.equal(status, "failed");
  assert.match(String(motivo), /^Destino recusado\./);
  assert.equal(banco.foraDoBanco.length, 0);
});

for (const tabela of ["erp_integration_configs", "erp_webhook_logs"]) {
  Deno.test(`o banco falhou ao ler ${tabela}: nenhum evento muda, e a próxima rodada tenta de novo`, async () => {
    const banco = cenario([evento("e1")], http(200), [configuracao()], {
      falhar: (p) => (p.tabela === tabela && p.metodo === "GET" ? { code: "57014", message: "canceling statement due to statement timeout" } : null),
    });
    const r = await rodar();
    assert.equal(r.status, 500);
    assert.deepEqual(situacao(banco, "e1"), ["pending", null]);
  });
}

Deno.test("um ERP lento não estica a execução além do próximo minuto", async () => {
  const relogio = Date.now;
  let passou = 0;
  const banco = cenario(Array.from({ length: 10 }, (_, i) => evento(`e${i}`, { created_at: haMinutos(20 - i) })), () => {
    passou += 10_000;
    return new Response("", { status: 200 });
  });
  Date.now = () => relogio() + passou;
  try {
    await rodar();
  } finally {
    Date.now = relogio;
  }
  assert.equal(banco.foraDoBanco.length, 5);
  assert.deepEqual(situacao(banco, "e9"), ["pending", null]);
});

Deno.test("integração desligada: o evento para, sem chamar o ERP", async () => {
  const banco = cenario([evento("e1")], http(200), [configuracao("org-1", { is_active: false })]);
  await rodar();
  assert.deepEqual(situacao(banco, "e1"), ["failed", "integração inativa ou sem URL"]);
  assert.equal(banco.foraDoBanco.length, 0);
});
