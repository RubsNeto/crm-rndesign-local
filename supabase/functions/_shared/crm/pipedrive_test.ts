// deno test supabase/functions/_shared/crm/pipedrive_test.ts
import assert from "node:assert/strict";
import { pipedrive } from "./pipedrive.ts";
import type { EntidadeCrm, EstruturaCrm } from "./tipos.ts";

const ESTRUTURA: EstruturaCrm = { pipelines: [], fields: {}, counts: {}, users: [] };

async function listar(entidade: EntidadeCrm, registros: Record<string, unknown>[]) {
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({ data: registros })))) as typeof fetch;
  try {
    return (await pipedrive.listar({ token: "t", domain: "acme" }, entidade, null, ESTRUTURA)).rows;
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("a hora do Pipedrive vem em UTC sem dizer: vai marcada, senão entraria 3 horas depois", async () => {
  const hora = "2026-11-18 14:30:00";
  for (const entidade of ["contacts", "companies", "deals"] as const) {
    const [linha] = await listar(entidade, [{ id: 1, name: "A", title: "A", add_time: hora }]);
    assert.equal(linha.created_at, "2026-11-18T14:30:00Z", entidade);
  }
  const [previsto, fechado] = await listar("deals", [
    { id: 1, title: "A", expected_close_date: "2026-12-31", close_time: hora }, { id: 2, title: "B", close_time: hora },
  ]);
  // A previsão é só o dia: segue como veio.
  assert.equal(previsto.close_date, "2026-12-31");
  assert.equal(fechado.close_date, "2026-11-18T14:30:00Z");
});
