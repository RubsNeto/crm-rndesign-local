// deno test --allow-env --allow-read supabase/functions/scheduled-message-dispatcher/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));

/** O que ficou gravado na conversa depois de uma rodada com esta mensagem agendada. */
async function enviar(created_by: string | null) {
  const banco = usarBanco({
    scheduled_messages: [{
      id: "s1", org_id: "o", contact_id: "p", conversation_id: "c", message: "Oi, {{nome}}! Recebemos a sua mensagem.", created_by,
      status: "pending", scheduled_at: new Date(Date.now() - 60_000).toISOString(),
    }],
    conversations: [{ id: "c", org_id: "o", provider: "evolution", phone_number: "5511987654321", channel: "whatsapp", channel_account_id: "k", is_demo: false, status: "waiting", contact_id: "p" }],
    contacts: [{ id: "p", first_name: "Ana", last_name: null, email: null, company: null }],
    channel_accounts: [{
      id: "k", org_id: "o", provider: "evolution", channel: "whatsapp", label: "V", role: "ambos", is_active: true, ai_enabled: true, created_at: "2026-12-01T12:00:00Z",
      evolution: { server_url: "https://evo.empresa.com", api_key: "k", instance_name: "v", is_active: true },
    }],
  }, {
    rpcs: { internal_cron_secret: () => "segredo", registrar_envio_do_crm: () => null },
    rede: () => Response.json({ key: { id: "evo-1" } }),
  });
  const { corpo } = await chamar({}, { "x-cron-secret": "segredo" });
  assert.deepEqual([corpo.enviadas, corpo.falharam], [1, 0], JSON.stringify(corpo));
  assert.equal(banco.tabelas.scheduled_messages[0].status, "sent");
  return banco.gravados("conversation_messages")[0];
}

// O gatilho marcar_quem_espera só tira o cliente da fila quando a mensagem não tem esta origem.
Deno.test("a que uma automação agendou sai marcada como automática: ela não responde o cliente", async () => {
  const m = await enviar(null);
  assert.equal(m.origem, "automacao");
  assert.match(String(m.content), /^Oi, Ana! Recebemos/);
});

Deno.test("a que uma pessoa agendou é resposta dela", async () => {
  const m = await enviar("u1");
  assert.equal(m.origem ?? null, null);
});
