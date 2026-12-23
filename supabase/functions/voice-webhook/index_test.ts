// deno test --allow-env --allow-read supabase/functions/voice-webhook/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "11111111-1111-4111-8111-111111111111";
const comAgente = (contato: Linha | null, quemE: Linha[] = []) =>
  usarBanco({ voice_agents: [{ id: "a1", org_id: ORG, webhook_secret: "segredo", prompt_extra: null }], contacts: quemE }, {
    rpcs: { achar_contato_pelo_telefone: () => contato },
  });
const ligou = (corpo: Linha) => chamar(corpo, { "x-el-webhook-secret": "segredo" }, `/?org=${ORG}&tipo=inicio`);
const RECEBIDA = { caller_id: "+551187654321", called_number: "+551133334444", call_sid: "CA1", conversation_id: "conv-1" };

Deno.test("ligação recebida: o contato é achado pelo telefone em qualquer formato, e o agente sabe o nome", async () => {
  const banco = comAgente({ id: "c1", avatar_synced_at: null }, [{ id: "c1", first_name: "Ana", last_name: "Souza" }]);
  const r = await ligou(RECEBIDA);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal((r.corpo.dynamic_variables as Linha).lead_name, "Ana Souza");
  const busca = banco.pedidos.find((p) => p.tabela === "rpc/achar_contato_pelo_telefone")!.corpo as Linha;
  assert.deepEqual([busca.p_org, busca.p_telefone, busca.p_adotar], [ORG, "+551187654321", false]);
  assert.equal(banco.gravados("calls")[0].contact_id, "c1");
});

Deno.test("quem só tem o telefone no lugar do nome não é chamado pelo número", async () => {
  comAgente({ id: "c1", avatar_synced_at: null }, [{ id: "c1", first_name: "5511987654321", last_name: null }]);
  assert.equal(((await ligou(RECEBIDA)).corpo.dynamic_variables as Linha).lead_name, "cliente");
});

Deno.test("número que ninguém conhece: a ligação é registrada sem contato", async () => {
  const banco = comAgente(null);
  assert.equal(((await ligou(RECEBIDA)).corpo.dynamic_variables as Linha).lead_name, "cliente");
  assert.equal(banco.gravados("calls")[0].contact_id, null);
});

Deno.test("sem o segredo, nada é lido nem gravado", async () => {
  const banco = comAgente(null);
  const r = await chamar(RECEBIDA, {}, `/?org=${ORG}&tipo=inicio`);
  assert.equal(r.status, 401);
  assert.deepEqual(banco.gravados("calls"), []);
});
