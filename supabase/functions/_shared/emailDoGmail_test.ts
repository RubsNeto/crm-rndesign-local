// deno test supabase/functions/_shared/emailDoGmail_test.ts
import assert from "node:assert/strict";
import { corpoDaMensagem, dataDaMensagem, enderecosDoCabecalho, idDoEmailDoGmail } from "./emailDoGmail.ts";

Deno.test("o id é um uuid, sempre o mesmo para a mesma mensagem da mesma caixa", async () => {
  const id = await idDoEmailDoGmail("org-1", "Eu@Empresa.com", "18c2f0a1b2c3d4e5");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(await idDoEmailDoGmail("org-1", "eu@empresa.com ", "18c2f0a1b2c3d4e5"), id);
  // O id do Gmail se repete entre caixas, e a mesma caixa pode estar em duas empresas.
  assert.notEqual(await idDoEmailDoGmail("org-1", "bia@empresa.com", "18c2f0a1b2c3d4e5"), id);
  assert.notEqual(await idDoEmailDoGmail("org-2", "eu@empresa.com", "18c2f0a1b2c3d4e5"), id);
});

Deno.test("endereços do cabeçalho: com nome, sem nome, vários e com vírgula no nome", () => {
  assert.deepEqual(enderecosDoCabecalho('"Souza, Ana" <Ana@X.com>, bia@x.com.br'), ["ana@x.com", "bia@x.com.br"]);
  assert.deepEqual(enderecosDoCabecalho("ana@x.com"), ["ana@x.com"]);
  assert.deepEqual(enderecosDoCabecalho("undisclosed-recipients:;"), []);
});

Deno.test("a data do cabeçalho; torta ou ausente, a do Gmail", () => {
  const ms = String(Date.UTC(2026, 10, 9, 13));
  assert.equal(dataDaMensagem("Mon, 9 Nov 2026 10:00:00 -0300", "1"), "2026-11-09T13:00:00.000Z");
  assert.equal(dataDaMensagem("ontem", ms), "2026-11-09T13:00:00.000Z");
  assert.equal(dataDaMensagem("", ms), "2026-11-09T13:00:00.000Z");
});

Deno.test("o corpo: o HTML como veio, e o texto puro com as quebras de linha", () => {
  const dados = (t: string) => ({ data: btoa(t) });
  assert.equal(corpoDaMensagem({ mimeType: "multipart/mixed", parts: [{ mimeType: "text/html", body: dados("<b>Oi</b>\n") }] }), "<b>Oi</b>\n");
  assert.equal(corpoDaMensagem({ mimeType: "text/plain", body: dados("Oi\r\nAna & Bia\r\n") }), "<p>Oi<br>Ana &amp; Bia</p>");
  assert.equal(corpoDaMensagem({ mimeType: "multipart/mixed", parts: [] }), "");
});
