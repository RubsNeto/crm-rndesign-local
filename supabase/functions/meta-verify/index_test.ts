// deno test --allow-env --allow-read supabase/functions/meta-verify/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const NUMERO = "1234567890";
const CONTA = "9876543210";
const DADOS = { phone_number_id: NUMERO, business_account_id: CONTA, access_token: "token", app_secret: "segredo" };

const cenario = ({ numeros = [NUMERO], assinatura = 200, ehAdmin = true } = {}) => usarBanco({
  profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }],
  meta_configs: [],
}, {
  rpcs: { has_role: () => ehAdmin },
  rede: (url) => {
    const [corpo, status]: [unknown, number] = url.includes("/auth/v1/user") ? [{ id: "u1", aud: "authenticated" }, 200]
      : url.includes("/subscribed_apps") ? [assinatura === 200 ? { success: true } : { error: { message: "Permissions error" } }, assinatura]
      : url.includes("/phone_numbers") ? [{ data: numeros.map((id) => ({ id })) }, 200]
      : [{ display_phone_number: "+55 11 4002-8922", verified_name: "Padaria Sol" }, 200];
    return new Response(JSON.stringify(corpo), { status });
  },
});
const verificar = (dados: Linha = DADOS) => chamar(dados, { Authorization: "Bearer sessao" });
const pedidosDeAssinatura = (banco: ReturnType<typeof cenario>) => banco.foraDoBanco.filter((p) => p.url.includes("/subscribed_apps"));

// Sem a assinatura, a Meta confirma o webhook e não manda nenhuma mensagem.
Deno.test("a conta conferida passa a entregar as mensagens a este app", async () => {
  const banco = cenario();
  const r = await verificar();
  assert.deepEqual([r.status, r.corpo.recebe_mensagens, r.corpo.webhook_verified], [200, true, false], JSON.stringify(r.corpo));
  const [pedido] = pedidosDeAssinatura(banco);
  assert.equal(pedido.method, "POST");
  assert.ok(pedido.url.endsWith(`/${CONTA}/subscribed_apps`), pedido.url);
  assert.equal(pedido.headers.get("Authorization"), "Bearer token");
});

Deno.test("a Meta recusou a assinatura: a conta fica salva e a tela é avisada", async () => {
  const banco = cenario({ assinatura: 403 });
  const r = await verificar();
  assert.deepEqual([r.status, r.corpo.recebe_mensagens], [200, false]);
  assert.equal(banco.gravados("meta_configs").length, 1);
});

Deno.test("número de outra conta: nada é salvo nem assinado", async () => {
  const banco = cenario({ numeros: ["555"] });
  const r = await verificar();
  assert.equal(r.status, 400);
  assert.match(String(r.corpo.error), /não está no Business Account ID/);
  assert.deepEqual([banco.gravados("meta_configs").length, pedidosDeAssinatura(banco).length], [0, 0]);
});

Deno.test("só o administrador conecta", async () => {
  const banco = cenario({ ehAdmin: false });
  assert.equal((await verificar()).status, 403);
  assert.equal(banco.gravados("meta_configs").length, 0);
});
