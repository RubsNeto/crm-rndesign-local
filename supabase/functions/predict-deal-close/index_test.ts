// deno test --allow-env --allow-read supabase/functions/predict-deal-close/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const prever = await carregarFunction(() => import("./index.ts"), { ANTHROPIC_API_KEY: "chave-de-teste" });
const HA_DIAS = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const NOMES_DE_DENTRO = /BANT|pipeline|\blead|score/i;

/** O negócio aberto há 90 dias, sem qualificação, e com o cliente em silêncio há 20. */
function cenario({ teto = true, daIA = "" }: { teto?: boolean; daIA?: string } = {}) {
  return usarBanco(
    {
      profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }],
      deals: [{
        id: "d1", org_id: "org-1", status: "open", value: 1000, created_at: HA_DIAS(90), qualification: null, ai_close_probability: null,
        stage: { name: "Proposta", win_probability: 40 }, contact: { id: "c1", lead_score: 15, first_name: "Ana" },
      }],
      conversations: [{ id: "k1", org_id: "org-1", contact_id: "c1", last_message_at: HA_DIAS(20) }],
      conversation_messages: [],
    },
    {
      rpcs: { has_role: () => true, reservar_pedido_de_token: () => teto, get_org_ai_keys: () => [] },
      rede: (url) => url.includes("/auth/v1/user")
        ? Response.json({ id: "u1", aud: "authenticated" })
        : Response.json({ content: [{ type: "text", text: daIA }], stop_reason: "end_turn", usage: {} }),
    },
  );
}
const pedir = async () => (await prever({ deal_id: "d1" }, { Authorization: "Bearer sessao" })).corpo;

Deno.test("sem a IA, os fatores saem em português, com os nomes da tela (AOV-8)", async () => {
  const banco = cenario({ teto: false });
  const { probability, factors } = await pedir();
  // 40 da etapa, menos 8 (qualificação), 12 (sem contato) e 8 (tempo no funil).
  assert.equal(probability, 12);
  assert.deepEqual((factors as Linha[]).map((f) => f.factor), ["Qualificação incompleta", "20 dias sem contato", "90 dias no funil"]);
  assert.ok(!NOMES_DE_DENTRO.test(JSON.stringify(factors)));
  assert.equal(banco.foraDoBanco.filter((p) => !p.url.includes("/auth/")).length, 0);
});

Deno.test("para a IA, os sinais já vão com os nomes da tela, e a instrução pede português simples", async () => {
  const banco = cenario({ daIA: '{"probability": 30, "factors": [{"factor": "Muito tempo no funil", "impact": "negativo"}]}' });
  const { probability, factors } = await pedir();
  assert.equal(probability, 30);
  assert.deepEqual(factors, [{ factor: "Muito tempo no funil", impact: "negativo" }]);
  const pedido = await banco.foraDoBanco.find((p) => p.url.includes("anthropic"))!.json() as { system: string; messages: { content: string }[] };
  assert.ok(!NOMES_DE_DENTRO.test(pedido.messages[0].content), pedido.messages[0].content);
  assert.match(pedido.messages[0].content, /"dias_no_funil": 90/);
  assert.match(pedido.messages[0].content, /"respostas_de_qualificacao": "0 de 4"/);
  assert.match(pedido.system, /Quem lê é o vendedor: escreva em português simples/);
});
