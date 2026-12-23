// deno test --allow-env --allow-read supabase/functions/webhook-dispatcher/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, HOST_DO_BANCO, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";
import { type NaFila, naOrdemDoNegocio } from "./ordem.ts";

Object.defineProperty(Deno, "resolveDns", { configurable: true, value: async (_h: string, tipo: string) => (tipo === "A" ? ["93.184.216.34"] : []) });
const chamar = await carregarFunction(() => import("./index.ts"));

const ORG = "org-1";
const MIN = 60_000;
const em = (ms: number) => new Date(Date.now() + ms).toISOString();
const destino = (id: string, extra: Linha = {}): Linha => ({
  id, org_id: ORG, url: `https://${id}.exemplo.com.br/entrada`, secret: "segredo-do-destino", headers: null, format: "flowcrm", recipe: null,
  is_active: true, consecutive_failures: 0, ...extra,
});
/** Uma entrega: o que aconteceu há `ha` ms e só pode sair daqui a `vence` ms (negativo: já venceu). */
const entrega = (id: string, ha: number, vence: number, extra: Linha = {}): Linha => ({
  id, org_id: ORG, endpoint_id: "gestor", event_id: `ev-${id}`, event: "deal.updated", status: "pending", attempts: 0,
  created_at: em(-ha), updated_at: em(-ha), next_attempt_at: em(vence), payload: { event: "deal.updated", data: { deal: { id: "d1", value: id } } }, ...extra,
});
const rede = (responder: (host: string) => Response | Promise<Response> = () => new Response("ok")) => async (url: string) => await responder(new URL(url).hostname);
const cenario = (tabelas: Record<string, Linha[]>, responder?: (host: string) => Response | Promise<Response>) => usarBanco(
  { webhook_endpoints: [destino("gestor")], ...tabelas },
  { rpcs: { internal_cron_secret: () => "segredo", has_role: () => true }, rede: rede(responder) },
);
const rodar = () => chamar({}, { "x-cron-secret": "segredo" });
/** O que saiu para fora, na ordem: o id da entrega. */
const sairam = (banco: ReturnType<typeof usarBanco>) => banco.foraDoBanco.map((r) => r.headers.get("X-FlowCRM-Delivery"));

const naFila = (id: string, created_at: string, negocio: string | null = "d1", endpoint_id = "gestor"): NaFila => ({ id, endpoint_id, created_at, negocio });
const ids = (fila: NaFila[]) => fila.map((e) => e.id);

Deno.test("ordem: a entrega mais antiga do mesmo negócio vai antes, mesmo que só vencesse depois", () => {
  assert.deepEqual(ids(naOrdemDoNegocio([naFila("nova", "2026-12-22T10:30:00+00:00")], [naFila("antiga", "2026-12-22T10:00:00+00:00")])), ["antiga", "nova"]);
  // As duas já venceram, e a antiga venceu por último.
  assert.deepEqual(ids(naOrdemDoNegocio([naFila("nova", "2026-12-22T10:05:30+00:00"), naFila("antiga", "2026-12-22T10:05:00+00:00")], [])), ["antiga", "nova"]);
});

Deno.test("ordem: outro negócio, outro destino e evento sem negócio seguem como estavam", () => {
  const vez = [naFila("a", "2026-12-22T10:30:00+00:00"), naFila("contato", "2026-12-22T09:00:00+00:00", null)];
  const esperando = [
    naFila("outro-negocio", "2026-12-22T10:00:00+00:00", "d2"), naFila("outro-destino", "2026-12-22T10:00:00+00:00", "d1", "n8n"),
    naFila("contato-antigo", "2026-12-22T08:00:00+00:00", null), naFila("mais-nova", "2026-12-22T10:40:00+00:00"),
  ];
  assert.deepEqual(ids(naOrdemDoNegocio(vez, esperando)), ["a", "contato"]);
});

Deno.test("a venda corrigida não volta ao valor antigo: a que falhou sai antes da correção", async () => {
  const banco = cenario({
    webhook_deliveries: [
      entrega("corrigida", 10_000, -10_000),
      entrega("falhou", 6 * MIN, 25 * MIN, { status: "retrying", attempts: 2 }),
      entrega("outro-negocio", 6 * MIN, 25 * MIN, { status: "retrying", attempts: 2, payload: { data: { deal: { id: "d2" } } } }),
    ],
  });
  const r = await rodar();
  assert.deepEqual(r.corpo, { ok: true, enviadas: 2, falhas: 0 });
  assert.deepEqual(sairam(banco), ["falhou", "corrigida"]);
  assert.equal(banco.tabelas.webhook_deliveries.find((e) => e.id === "outro-negocio")!.status, "retrying");
});

Deno.test("um destino que não responde não segura os outros", async () => {
  let chegouNoOutro = () => {};
  const outro = new Promise<void>((r) => { chegouNoOutro = r; });
  const banco = cenario({
    webhook_endpoints: [destino("lento"), destino("rapido")],
    webhook_deliveries: [entrega("1", 60_000, -60_000, { endpoint_id: "lento" }), entrega("2", 30_000, -30_000, { endpoint_id: "rapido" })],
  }, async (host) => {
    if (host.startsWith("rapido")) { chegouNoOutro(); return new Response("ok"); }
    // Só responde depois que o outro recebeu: numa fila de um em um, a espera estouraria aqui.
    const chegou = await Promise.race([outro.then(() => true), new Promise((r) => setTimeout(() => r(false), 2_000))]);
    return new Response("", { status: chegou ? 200 : 504 });
  });
  const r = await rodar();
  assert.deepEqual(r.corpo, { ok: true, enviadas: 2, falhas: 0 }, JSON.stringify(banco.tabelas.webhook_deliveries));
});

const COMO_ADMIN = { Authorization: "Bearer sessao" };
const EQUIPE = { profiles: [{ id: "u1", org_id: ORG, is_active: true, is_approved: true }] };
/** O login da administradora e, para o resto, o que o destino responde. */
const comLogin = (status: number) => (host: string) => host === HOST_DO_BANCO
  ? new Response(JSON.stringify({ id: "u1", aud: "authenticated" }), { headers: { "Content-Type": "application/json" } })
  : new Response("resposta", { status });

for (const [caso, status, solta] of [["aceito solta", 200, true], ["recusado não solta", 503, false]] as const) {
  Deno.test(`o teste ${caso} o que esperava nova tentativa neste destino`, async () => {
    const banco = cenario({
      ...EQUIPE,
      webhook_endpoints: [destino("gestor"), destino("n8n")],
      webhook_deliveries: [
        entrega("espera", 10 * MIN, 20 * MIN, { status: "retrying", attempts: 3 }),
        entrega("de-outro", 10 * MIN, 20 * MIN, { status: "retrying", attempts: 3, endpoint_id: "n8n" }),
      ],
    }, comLogin(status));
    const r = await chamar({ action: "test", endpoint_id: "gestor" }, COMO_ADMIN);
    assert.equal(r.status, solta ? 200 : 502, JSON.stringify(r.corpo));
    const vence = (id: string) => Date.parse(String(banco.tabelas.webhook_deliveries.find((e) => e.id === id)!.next_attempt_at));
    assert.equal(vence("espera") <= Date.now(), solta);
    assert.ok(vence("de-outro") > Date.now());
  });
}
