// deno test --allow-env --allow-read supabase/functions/calendar/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const calendario = await carregarFunction(() => import("./index.ts"));
const DO_COLEGA = {
  id: "i2", org_id: "org-1", user_id: "u2", provider: "nylas", grant_id: "grant-2", grant_provider: "google", account_email: "bia@empresa.com",
  calendar_id: "primary", status: "connected", sync_enabled: true, create_meet: false, api_base: null,
};

/** Quem pede é a u1, que não conectou calendário; a reunião é da u2, que conectou. */
function cenario({ reuniao = {}, falhar, enxerga = true }: {
  reuniao?: Linha; falhar?: (tabela: string) => boolean; enxerga?: boolean;
} = {}) {
  return usarBanco(
    {
      profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }],
      calendar_integrations: [DO_COLEGA],
      appointments: [{
        id: "r1", org_id: "org-1", owner_id: "u2", title: "Visita", status: "scheduled", timezone: "America/Sao_Paulo",
        starts_at: "2026-12-23T13:00:00Z", ends_at: "2026-12-23T13:30:00Z", external_event_id: null, contacts: null, ...reuniao,
      }],
    },
    {
      rpcs: { has_role: () => false, get_org_api_key: () => "chave" },
      falhar: (p) => (falhar?.(p.tabela) ? { code: "57014", message: "canceling statement due to statement timeout" } : null),
      carteira: () => enxerga,
      rede: (url) => url.includes("/auth/v1/user")
        ? Response.json({ id: "u1", aud: "authenticated" })
        : Response.json({ data: { id: "evento-1" } }),
    },
  );
}
const pedir = (corpo: Linha) => calendario(corpo, { Authorization: "Bearer sessao" });
const ESPELHAR = { action: "sync_event", appointment_id: "r1" };
/** O que mudou no calendário de fora. A leitura, que procura um evento repetido, não conta. */
const gravadosNoNylas = (banco: ReturnType<typeof cenario>) =>
  banco.foraDoBanco.filter((p) => p.url.includes("nylas") && p.method !== "GET").map((p) => [p.method, new URL(p.url).pathname]);

Deno.test("quem não tem calendário marca para um colega: a reunião vai para o calendário do colega", async () => {
  const banco = cenario();
  const { status, corpo } = await pedir(ESPELHAR);
  assert.equal(status, 200);
  assert.equal(corpo.calendar_sync_status, "synced");
  assert.equal(banco.tabelas.appointments[0].external_event_id, "evento-1");
  assert.deepEqual(gravadosNoNylas(banco), [["POST", "/v3/grants/grant-2/events"]]);
});

Deno.test("cancelada por quem não tem calendário, ela sai do calendário do colega", async () => {
  const banco = cenario({ reuniao: { status: "cancelled", external_event_id: "evento-1" } });
  assert.equal((await pedir(ESPELHAR)).status, 200);
  assert.deepEqual(gravadosNoNylas(banco), [["DELETE", "/v3/grants/grant-2/events/evento-1"]]);
});

Deno.test("a reunião fora da carteira de quem pede continua recusada", async () => {
  const banco = cenario({ enxerga: false });
  const { status, corpo } = await pedir(ESPELHAR);
  assert.deepEqual([status, corpo.error], [403, "Essa reunião está com outra pessoa da equipe."]);
  assert.equal(banco.foraDoBanco.filter((p) => p.url.includes("nylas")).length, 0);
});

Deno.test("ligar ou desligar o próprio calendário sem ter um continua dizendo que não há", async () => {
  cenario();
  const { status, corpo } = await pedir({ action: "update", sync_enabled: true });
  assert.deepEqual([status, corpo.error], [404, "Nenhum calendário conectado."]);
});

Deno.test("se o banco não respondeu, não diz que o calendário está desconectado (TRV-9)", async () => {
  cenario({ falhar: (tabela) => tabela === "calendar_integrations" });
  const { status, corpo } = await pedir({ action: "status" });
  assert.deepEqual([status, corpo.error], [500, "Não foi possível ler o calendário agora. Tente de novo."]);
});
