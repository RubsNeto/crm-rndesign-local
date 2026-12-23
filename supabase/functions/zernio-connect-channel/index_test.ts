// deno test --allow-env --allow-read supabase/functions/zernio-connect-channel/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco } from "../../../src/test/functionDeTeste.ts";

const conectar = await carregarFunction(() => import("./index.ts"));

function cenario() {
  return usarBanco(
    {
      profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }],
      zernio_configs: [{ org_id: "org-1", api_key: "sk_exemplo", profile_id: "66a1f0c2a4b9d3e8f1a2b3c4" }],
    },
    {
      rpcs: { has_role: () => true },
      rede: (url) => (url.includes("/auth/v1/")
        ? Response.json({ id: "u1", aud: "authenticated", role: "authenticated" })
        : Response.json({ authUrl: "https://zernio.exemplo/entrar" })),
    },
  );
}
const pedir = (channel: string) => conectar({ channel }, { Authorization: "Bearer sessao" });

Deno.test("canal com login no Zernio: devolve o endereço para abrir", async () => {
  const banco = cenario();
  assert.deepEqual((await pedir("instagram")).corpo, { ok: true, authUrl: "https://zernio.exemplo/entrar" });
  assert.match(banco.foraDoBanco.at(-1)!.url, /\/connect\/instagram\?profileId=66a1f0c2a4b9d3e8f1a2b3c4$/);
});

Deno.test("Telegram e Bluesky não têm login lá: a pessoa lê isso, e o Zernio nem é chamado", async () => {
  for (const canal of ["telegram", "bluesky"]) {
    const banco = cenario();
    const { status, corpo } = await pedir(canal);
    assert.equal(status, 400);
    assert.equal(corpo.error, "Este canal ainda não se conecta por aqui.");
    assert.equal(banco.foraDoBanco.filter((p) => p.url.includes("zernio")).length, 0);
  }
});
