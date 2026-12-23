// deno test --allow-env --allow-read supabase/functions/validate-api-key/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco } from "../../../src/test/functionDeTeste.ts";

const testar = await carregarFunction(() => import("./index.ts"));

function cenario(elevenLabs: () => Response = () => new Response("{}")) {
  return usarBanco(
    { profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }] },
    {
      rpcs: { has_role: () => true, get_org_api_key: () => "chave-guardada" },
      rede: (url) => (url.includes("/auth/v1/") ? Response.json({ id: "u1", aud: "authenticated", role: "authenticated" }) : elevenLabs()),
    },
  );
}
const pedir = async (service_name: string) => (await testar({ service_name }, { Authorization: "Bearer sessao" })).corpo;

Deno.test("serviço sem teste não vira \"chave válida\" só porque está guardado (INT-8)", async () => {
  cenario();
  assert.deepEqual(await pedir("resend"), { status: "error", aviso: "Não dá para testar este serviço aqui. A chave está guardada." });
});

Deno.test("ElevenLabs: só a recusa dela é chave inválida; fora do ar, não (INT-8)", async () => {
  const banco = cenario(() => new Response("{}", { status: 401 }));
  assert.deepEqual(await pedir("elevenlabs"), { status: "invalid" });
  assert.equal(banco.foraDoBanco.at(-1)?.headers.get("xi-api-key"), "chave-guardada");
  cenario(() => new Response("", { status: 502 }));
  assert.equal((await pedir("elevenlabs")).status, "error");
  cenario(() => { throw new TypeError("sem rede"); });
  assert.equal((await pedir("elevenlabs")).status, "error");
  cenario();
  assert.deepEqual(await pedir("elevenlabs"), { status: "valid" });
});
