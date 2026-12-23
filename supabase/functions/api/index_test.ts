// deno test --allow-env --allow-read supabase/functions/api/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const CHAVE = "fcrm_live_teste";
const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(CHAVE)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
const CONTATO = "11111111-1111-4111-8111-111111111111";
const NEGOCIO = "55555555-5555-4555-8555-555555555555";

const comChave = (opcoes: Parameters<typeof usarBanco>[1] = {}, tabelas: Record<string, Linha[]> = {}) =>
  usarBanco({
    api_keys: [{ id: "k1", org_id: "org-1", name: "n8n", key_hash: hash, scopes: ["contacts:write", "deals:write", "activities:write"], rate_limit_per_minute: 60, revoked_at: null }],
    organizations: [{ id: "org-1", business_model: "b2c" }],
    contacts: [{ id: CONTATO, org_id: "org-1", email: "ana@cliente.com", company_id: null, merged_into_id: null }],
    deals: [], activities: [], api_request_logs: [], ...tabelas,
  }, { rpcs: { consumir_cota_api: () => true }, ...opcoes });
const enviar = (caminho: string, corpo: unknown) => chamar(corpo, { Authorization: `Bearer ${CHAVE}` }, `/api${caminho}`);

Deno.test("sem conferir o limite por minuto, a chamada não passa (INT-23)", async () => {
  // Sem a RPC, o banco responde erro.
  const banco = comChave({ rpcs: {} });
  const r = await enviar("/deals", { contact_id: CONTATO, title: "Novo" });
  assert.deepEqual([r.status, r.corpo.error], [503, "Não deu para conferir o limite de chamadas agora. Tente de novo em instantes."]);
  assert.equal(banco.tabelas.deals.length, 0);
});

Deno.test("dentro do limite passa; acima dele é 429", async () => {
  comChave();
  assert.equal((await enviar("/deals", { contact_id: CONTATO, title: "Novo" })).status, 201);
  comChave({ rpcs: { consumir_cota_api: () => false } });
  assert.equal((await enviar("/deals", { contact_id: CONTATO, title: "Novo" })).status, 429);
});

Deno.test("a data de fechamento e o vencimento são os de Brasília", async () => {
  const banco = comChave();
  await enviar("/deals", { contact_id: CONTATO, title: "Novo", close_date: "2026-12-31T00:00:00.000Z" });
  await enviar("/activities", { title: "Ligar", due_date: "2026-12-31T10:00" });
  assert.equal(banco.gravados("deals")[0].close_date, "2026-12-31");
  assert.equal(banco.gravados("activities")[0].due_date, "2026-12-31T13:00:00.000Z");
  const semData = await enviar("/activities", { title: "Ligar" });
  assert.equal(semData.status, 201);
  assert.equal(banco.gravados("activities")[1].due_date, null);
});

Deno.test("a data que não dá para entender é 422, e nada é gravado (INT-22)", async () => {
  const banco = comChave({}, { deals: [{ id: NEGOCIO, org_id: "org-1", contact_id: CONTATO, status: "open", stage_id: null, title: "Antigo" }] });
  for (const [caminho, corpo] of [
    ["/deals", { contact_id: CONTATO, title: "Novo", close_date: "31/02/2026" }],
    ["/activities", { title: "Ligar", due_date: "amanhã" }],
  ] as const) {
    const r = await enviar(caminho, corpo);
    assert.equal(r.status, 422, caminho);
    assert.match(String(r.corpo.error), /^Não entendi a data "/);
  }
  assert.deepEqual([banco.tabelas.deals.length, banco.tabelas.activities.length], [1, 0]);
});

for (const [code, status, frase] of [
  ["57014", 500, "Não deu para concluir agora. Tente de novo em instantes."],
  ["23514", 422, "Um dos campos veio com um valor que o CRM não aceita."],
] as const) {
  Deno.test(`o banco recusou com ${code}: ${status}, sem a mensagem crua na resposta nem no registro (SEG-12)`, async () => {
    const banco = comChave({ falhar: (p) => (p.tabela === "contacts" && p.metodo === "POST" ? { code, message: 'relation "contacts" ana@cliente.com' } : null) });
    const r = await enviar("/contacts", { email: "nova@cliente.com", status: "qualquer" });
    assert.deepEqual([r.status, r.corpo.error], [status, frase]);
    assert.equal(banco.gravados("api_request_logs").at(-1)?.error, frase);
  });
}
