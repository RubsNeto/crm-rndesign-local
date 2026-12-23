// deno test supabase/functions/_shared/crm/tipos_test.ts
import assert from "node:assert/strict";
import { limpar } from "./tipos.ts";
import { lerValor } from "../valor.ts";

Deno.test("valor da API do CRM: o ponto é decimal, e a importação lê o mesmo número", () => {
  // 150.125 como texto seria lido como cento e cinquenta mil (o ponto do milhar no Brasil).
  for (const [veio, vale] of [[150.125, 150.13], ["150.125", 150.13], [1500, 1500], ["1500.5", 1500.5], [0, 0]] as const) {
    assert.equal(lerValor(limpar({ value: veio }).value), vale);
  }
  assert.deepEqual(limpar({ value: null, title: "" }), {});
  // Só o valor: os outros números seguem como vieram.
  assert.deepEqual(limpar({ external_id: 321, "custom:nota": 0.125 }), { external_id: "321", "custom:nota": "0.125" });
});
