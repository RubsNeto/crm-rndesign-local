// deno test --allow-env --allow-read supabase/functions/message-templates/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const ORG = "org-1";
const conta = (id: string, provider: string, extra: Linha = {}): Linha => ({
  id, org_id: ORG, provider, channel: "whatsapp", label: id, role: "passivo", is_active: true, created_at: "2026-01-01T00:00:00Z",
  zernio_account_id: provider === "zernio" ? `z-${id}` : null,
  meta: provider === "meta_official" ? { phone_number_id: "f", access_token: "t", business_account_id: `waba-${id}`, is_active: true } : null,
  ...extra,
});
const CONTAS = [
  conta("vendas", "meta_official"), conta("loja", "zernio"), conta("insta", "zernio", { channel: "instagram" }),
  conta("alheia", "zernio", { org_id: "outra" }),
];
const cenario = (ehAdmin = true) => usarBanco({
  profiles: [{ id: "u1", org_id: ORG, is_active: true, is_approved: true }],
  channel_accounts: CONTAS.map((c) => ({ ...c })),
  zernio_configs: [{ org_id: ORG, api_key: "chave", profile_id: "p1" }],
}, {
  rpcs: { has_role: () => ehAdmin },
  rede: (url, pedido) => new Response(JSON.stringify(
    url.includes("/auth/v1/user") ? { id: "u1", aud: "authenticated" }
      : pedido.method === "POST" ? { template: { id: "m1", name: "aviso", status: "pending" } }
      : url.includes("zernio") ? { templates: [{ name: "do_zernio", language: "pt_BR", status: "approved", components: [{ type: "body", text: "Oi {{1}}" }] }] }
      : { data: [{ name: "da_meta", language: "pt_BR", status: "APPROVED", components: [{ type: "BODY", text: "Oi" }] }] },
  )),
});
const pedir = (corpo: Linha) => chamar(corpo, { Authorization: "Bearer sessao" });
const nomes = (corpo: Linha) => (corpo.templates as Linha[]).map((t) => t.name);

// Com a Meta e o Zernio ligados, a lista era sempre a da Meta: na conversa do Zernio
// apareciam modelos que não existem naquele número.
Deno.test("com o número escolhido, os modelos são os dele", async () => {
  const banco = cenario();
  const r = await pedir({ action: "list", conta: "loja" });
  assert.deepEqual([r.corpo.provider, nomes(r.corpo)], ["zernio", ["do_zernio"]]);
  assert.match(banco.foraDoBanco.at(-1)!.url, /accountId=z-loja$/);
});

Deno.test("sem escolher, vale a API oficial da Meta quando ela está ligada", async () => {
  cenario();
  assert.deepEqual(nomes((await pedir({ action: "list" })).corpo), ["da_meta"]);
});

Deno.test("o modelo novo vai para o número escolhido", async () => {
  const banco = cenario();
  const r = await pedir({ action: "create", conta: "loja", name: "aviso", category: "UTILITY", language: "pt_BR", body_text: "Oi {{1}}", example_params: ["Ana"] });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const enviado = await banco.foraDoBanco.at(-1)!.json();
  assert.deepEqual([enviado.accountId, enviado.name, enviado.components[0].type], ["z-loja", "aviso", "body"]);
});

for (const [caso, id] of [["de outra empresa", "alheia"], ["que não existe mais", "sumiu"], ["que não é do WhatsApp", "insta"]]) {
  Deno.test(`número ${caso}: recusa, sem cair em outro`, async () => {
    const banco = cenario();
    const r = await pedir({ action: "list", conta: id });
    assert.equal(r.status, 400);
    assert.match(String(r.corpo.error), /não está mais ligado/);
    assert.equal(banco.foraDoBanco.filter((p) => !p.url.includes("/auth/")).length, 0);
  });
}

Deno.test("criar é só do administrador; ver a lista, não", async () => {
  cenario(false);
  assert.equal((await pedir({ action: "create", name: "aviso", language: "pt_BR", body_text: "Oi" })).status, 403);
  cenario(false);
  assert.equal((await pedir({ action: "list" })).status, 200);
});
