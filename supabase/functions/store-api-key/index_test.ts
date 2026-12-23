// deno test --allow-env --allow-read supabase/functions/store-api-key/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const guardar = await carregarFunction(() => import("./index.ts"));
const chave = (id: string, service_name: string, user_id = "u1", org_id = "org-1"): Linha => ({ id, org_id, user_id, service_name, is_active: true });

function cenario(chaves: Linha[], falhar?: () => { code: string; message: string }) {
  return usarBanco(
    { profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }], api_keys_registry: chaves },
    {
      rpcs: { has_role: () => true, create_secret: () => "segredo-1" },
      falhar: (p) => (falhar && p.tabela === "rpc/create_secret" ? falhar() : null),
      rede: () => Response.json({ id: "u1", aud: "authenticated", role: "authenticated" }),
    },
  );
}
const mandar = (service_name: string) => guardar({ service_name, api_key: "re_nova", label: service_name }, { Authorization: "Bearer sessao" });

Deno.test("a chave entra em minúsculas, e a que ninguém lia (\"Resend\") sai da lista da empresa (INT-8)", async () => {
  const banco = cenario([
    chave("grafia-antiga", "Resend"),
    chave("de-outra-pessoa", "resend", "u2"),
    chave("de-outra-empresa", "Resend", "u9", "org-2"),
    chave("de-outro-servico", "resend_antigo", "u2"),
  ]);
  const r = await mandar("Resend");
  assert.deepEqual([r.status, r.corpo], [200, { success: true }]);
  assert.equal(banco.gravados("rpc/create_secret")[0].new_name, "resend_u1");
  const ativas = banco.tabelas.api_keys_registry.filter((l) => l.is_active).map((l) => [l.org_id, l.user_id, l.service_name]);
  assert.deepEqual(ativas.sort(), [["org-1", "u1", "resend"], ["org-1", "u2", "resend_antigo"], ["org-2", "u9", "Resend"]].sort());
});

Deno.test("o cofre que falha responde com uma frase nossa, e a chave de antes continua valendo (SEG-12)", async () => {
  const banco = cenario([chave("antes", "resend")], () => ({ code: "42501", message: "permission denied for schema vault" }));
  const r = await mandar("resend");
  assert.deepEqual([r.status, r.corpo], [500, { error: "Não deu para guardar a chave no cofre. Tente de novo." }]);
  assert.equal(banco.tabelas.api_keys_registry[0].is_active, true);
});
