// deno test supabase/functions/_shared/email_test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { enviarEmail, escolherProvedor, montarRemetente } from "./email.ts";

const resend = { provider: "resend" as const, from_name: "Empresa", from_email: "oi@empresa.com", reply_to: null, api_base: null };
const gmail = { ...resend, provider: "gmail" as const };

Deno.test("Resend configurado com chave e remetente vence", () => {
  assertEquals(escolherProvedor(resend, true, true), "resend");
});

Deno.test("Resend sem chave cai para o Gmail quando há conexão", () => {
  assertEquals(escolherProvedor(resend, false, true), "gmail");
});

Deno.test("Resend sem remetente mas com chave e sem Gmail ainda envia pelo Resend", () => {
  assertEquals(escolherProvedor({ ...resend, from_email: null }, true, false), "resend");
});

Deno.test("Gmail configurado sem conexão não envia", () => {
  assertEquals(escolherProvedor(gmail, true, false), null);
});

Deno.test("sem configuração usa o Gmail se houver conexão", () => {
  assertEquals(escolherProvedor(null, false, true), "gmail");
  assertEquals(escolherProvedor(null, false, false), null);
});

Deno.test("a resposta de uma conversa do Gmail sai por ele, mesmo com o Resend pronto", () => {
  assertEquals(escolherProvedor(resend, true, true, true), "gmail");
  // Sem a conta conectada, sai como e-mail novo da empresa.
  assertEquals(escolherProvedor(resend, true, false, true), "resend");
});

Deno.test("remetente com e sem nome", () => {
  assertEquals(montarRemetente("Empresa X", "oi@x.com"), "Empresa X <oi@x.com>");
  assertEquals(montarRemetente("  ", "oi@x.com"), "oi@x.com");
});

// Quem manda para muita gente precisa saber se o problema é deste e-mail ou da conta.
async function enviarComResposta(resposta: () => Response) {
  const linhas: Record<string, unknown> = { email_settings: resend, email_connections: null };
  const consulta = (tabela: string) => {
    const q: Record<string, unknown> = { insert: () => Promise.resolve({ error: null }), maybeSingle: () => Promise.resolve({ data: linhas[tabela] }) };
    for (const m of ["select", "eq", "order", "limit"]) q[m] = () => q;
    return q;
  };
  const admin = { from: consulta, rpc: () => Promise.resolve({ data: "re_chave", error: null }) } as unknown as SupabaseClient;
  const original = globalThis.fetch;
  const pedidos: RequestInit[] = [];
  globalThis.fetch = ((_url: string, init: RequestInit) => { pedidos.push(init); return Promise.resolve().then(resposta); }) as typeof fetch;
  try {
    const r = await enviarEmail(admin, { orgId: "o1", to: "ana@exemplo.com", subject: "Oi", html: "<p>Oi</p>", chaveUnica: "aviso-1" });
    return { r, chave: (pedidos[0].headers as Record<string, string>)["Idempotency-Key"] };
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("enviado, com a chave que impede o e-mail de sair duas vezes", async () => {
  const { r, chave } = await enviarComResposta(() => Response.json({ id: "e1" }));
  assertEquals([r.ok, r.id, chave], [true, "e1", "aviso-1"]);
});

Deno.test("recusa: o motivo sai em português e diz se é da conta ou deste e-mail", async () => {
  const { r: conta } = await enviarComResposta(() => Response.json({ name: "validation_error", message: "API key is invalid" }, { status: 400 }));
  assertEquals([conta.ok, conta.daConta, conta.motivo?.startsWith("O Resend não aceitou a chave salva.")], [false, true, true]);
  const { r: pessoa } = await enviarComResposta(() => Response.json({ name: "validation_error", message: "Invalid `to` field." }, { status: 422 }));
  assertEquals([pessoa.ok, pessoa.daConta, pessoa.motivo], [false, false, "O endereço de quem recebe não é um e-mail válido."]);
});

Deno.test("sem resposta: pode ter saído, e não lança", async () => {
  const { r } = await enviarComResposta(() => { throw new DOMException("demorou", "TimeoutError"); });
  assertEquals([r.ok, r.incerto, r.motivo], [false, true, "O serviço de e-mail não respondeu."]);
});
