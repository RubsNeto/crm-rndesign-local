// deno test --allow-env --allow-read supabase/functions/gmail-sync/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";
import { caixaDoGmail, contaDeEmail, mensagem, rpcsDoEmail } from "../../../src/test/gmailDeTeste.ts";

const sincronizar = await carregarFunction(() => import("./index.ts"));
const enviar = await carregarFunction(() => import("../send-email/index.ts"));
const LOGADO = { Authorization: "Bearer sessao" };
const EU = "eu@empresa.com";

const comCaixa = (gmail: ReturnType<typeof caixaDoGmail>, tabelas: Record<string, Linha[]> = {}, opcoes: Parameters<typeof usarBanco>[1] = {}) =>
  usarBanco({ ...contaDeEmail(EU), emails: [], contacts: [], ...tabelas }, { rpcs: rpcsDoEmail(), unicas: { emails: [["id"]] }, rede: gmail.rede, ...opcoes });

Deno.test("o e-mail enviado pelo CRM não entra de novo na sincronização, e continua ligado ao negócio", async () => {
  const gmail = caixaDoGmail(EU);
  const banco = comCaixa(gmail, { deals: [{ id: "11111111-1111-4111-8111-111111111111", org_id: "org-1", title: "Plano" }] });
  const envio = await enviar({ to: "ana@cliente.com", subject: "Proposta", body_html: "Segue", deal_id: "11111111-1111-4111-8111-111111111111" }, LOGADO);
  assert.equal(envio.status, 200, JSON.stringify(envio.corpo));

  const r = await sincronizar({}, LOGADO);
  assert.deepEqual([r.status, r.corpo], [200, { ok: true, synced: 0 }]);
  assert.equal(banco.tabelas.emails.length, 1);
  assert.equal(banco.tabelas.emails[0].deal_id, "11111111-1111-4111-8111-111111111111");
  // A mensagem que já está no CRM nem é baixada.
  assert.equal(gmail.lidas, 0);
});

Deno.test("sincronizar duas vezes grava cada mensagem uma vez, mesmo com duas na mesma hora e na mesma conversa", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m2", { threadId: "t1", texto: "Esqueci o anexo" }), mensagem("m1", { threadId: "t1" })]);
  const banco = comCaixa(gmail);
  // A segunda mensagem do mesmo segundo não pode ser tomada pela primeira.
  assert.equal((await sincronizar({}, LOGADO)).corpo.synced, 2);
  assert.equal((await sincronizar({}, LOGADO)).corpo.synced, 0);
  assert.equal(banco.tabelas.emails.length, 2);
});

Deno.test("a linha gravada antes do id calculado também não se repete", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m1", { threadId: "t1" })]);
  const banco = comCaixa(gmail, { emails: [{ id: "antiga", org_id: "org-1", thread_id: "t1", sent_at: "2026-11-09T13:00:00.000Z" }] });
  assert.equal((await sincronizar({}, LOGADO)).corpo.synced, 0);
  assert.equal(banco.tabelas.emails.length, 1);
});

Deno.test("rascunho do Gmail não vira e-mail enviado", async () => {
  const gmail = caixaDoGmail(EU, [{ ...mensagem("r1", { de: EU, para: "ana@cliente.com" }), labelIds: ["DRAFT"] }, mensagem("m1")]);
  const banco = comCaixa(gmail);
  assert.equal((await sincronizar({}, LOGADO)).corpo.synced, 1);
  assert.deepEqual(banco.tabelas.emails.map((e) => e.direction), ["inbound"]);
});

Deno.test("recebido: o destinatário é a caixa, e o contato é achado sem diferença de maiúscula", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m1", { para: "Eu <eu@empresa.com>, vendas@empresa.com" })]);
  const banco = comCaixa(gmail, { contacts: [
    { id: "juntado", org_id: "org-1", email: "ana@cliente.com", merged_into_id: "c1", created_at: "2026-01-01T00:00:00Z" },
    { id: "c1", org_id: "org-1", email: "Ana@Cliente.com", merged_into_id: null, created_at: "2026-02-01T00:00:00Z" },
  ] });
  await sincronizar({}, LOGADO);
  const { direction, from_email, to_emails, contact_id } = banco.tabelas.emails[0];
  assert.deepEqual({ direction, from_email, to_emails, contact_id }, {
    direction: "inbound", from_email: "ana@cliente.com", to_emails: ["eu@empresa.com", "vendas@empresa.com"], contact_id: "c1",
  });
});

Deno.test("e-mail em texto puro guarda as quebras de linha e não perde o que parece tag", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m1", { texto: "Oi, tudo bem?\r\n\r\nPreço < 100" })]);
  const banco = comCaixa(gmail);
  await sincronizar({}, LOGADO);
  assert.equal(banco.tabelas.emails[0].body_html, "<p>Oi, tudo bem?<br><br>Preço &lt; 100</p>");
});

Deno.test("data torta no cabeçalho não derruba a sincronização: vale a hora em que o Gmail recebeu", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m1", { data: "ontem", internalDate: String(Date.UTC(2026, 10, 9, 13)) }), mensagem("m2")]);
  const banco = comCaixa(gmail);
  assert.equal((await sincronizar({}, LOGADO)).corpo.synced, 2);
  assert.equal(banco.tabelas.emails[0].sent_at, "2026-11-09T13:00:00.000Z");
});

Deno.test("o banco recusou a gravação: a pessoa recebe uma frase, e não '1 e-mail novo'", async () => {
  const gmail = caixaDoGmail(EU, [mensagem("m1")]);
  comCaixa(gmail, {}, { falhar: (p) => (p.tabela === "emails" && p.metodo === "POST" ? { code: "42501", message: "permission denied for table emails" } : null) });
  const r = await sincronizar({}, LOGADO);
  assert.deepEqual([r.status, r.corpo], [500, { error: "Não foi possível sincronizar com o Gmail. Tente de novo em instantes." }]);
});

Deno.test("não deu para ler o que já está no CRM: para antes de gravar", async () => {
  const banco = comCaixa(caixaDoGmail(EU, [mensagem("m1")]), {}, { falhar: (p) => (p.tabela === "emails" && p.metodo === "GET" ? { code: "57014", message: "canceling statement" } : null) });
  assert.equal((await sincronizar({}, LOGADO)).status, 500);
  assert.deepEqual(banco.gravados("emails"), []);
});

Deno.test("outra sincronização gravou o mesmo e-mail no meio do caminho: não é erro nem e-mail novo", async () => {
  comCaixa(caixaDoGmail(EU, [mensagem("m1")]), {}, { falhar: (p) => (p.tabela === "emails" && p.metodo === "POST" ? { code: "23505", message: "duplicate key" } : null) });
  const r = await sincronizar({}, LOGADO);
  assert.deepEqual([r.status, r.corpo], [200, { ok: true, synced: 0 }]);
});

Deno.test("a conexão venceu: diz o que fazer, sem a resposta crua do Google", async () => {
  comCaixa(caixaDoGmail(EU), {}, {
    rede: (url) => url.includes("/auth/v1/user") ? Response.json({ id: "u1" }) : Response.json({ error: { code: 401, message: "Invalid Credentials" } }, { status: 401 }),
  });
  const r = await sincronizar({}, LOGADO);
  assert.deepEqual([r.status, r.corpo], [400, { error: VENCEU }]);
});

const VENCEU = "A conexão com o Gmail venceu. Conecte a conta de novo.";
const TOKEN = "https://oauth2.googleapis.com/token";
/** O token da caixa venceu (ou não), e o Google responde `renovar` a quem pede outro. */
function comTokenVelho(renovar: () => Response, vencido = true) {
  const conta = contaDeEmail(EU);
  Object.assign(conta.email_connections[0], { refresh_token: "renova", token_expiry: vencido ? "2026-11-01T00:00:00Z" : "2999-01-01T00:00:00Z" });
  const gmail = caixaDoGmail(EU);
  return usarBanco({ ...conta, emails: [], contacts: [] }, {
    rpcs: { ...rpcsDoEmail(), get_org_api_key: () => "credencial-do-google" },
    rede: (url, pedido) => {
      if (url === TOKEN) return renovar();
      const recusado = !vencido && url.includes("gmail.googleapis.com");
      return recusado ? Response.json({ error: { code: 401 } }, { status: 401 }) : gmail.rede(url, pedido);
    },
  });
}
const ACABOU = () => Response.json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, { status: 400 });

for (const [quando, vencido] of [["ao renovar o token vencido", true], ["antes de o token vencer, com o Gmail recusando", false]] as const) {
  Deno.test(`a pessoa tirou o acesso no Google (${quando}): a conta sai de "conectada", com a marca que a tela lê (INT-9)`, async () => {
    const banco = comTokenVelho(ACABOU, vencido);
    const r = await sincronizar({}, LOGADO);
    assert.deepEqual([r.status, r.corpo], [400, { error: VENCEU }]);
    const { is_active, access_token, refresh_token, token_expiry } = banco.tabelas.email_connections[0];
    assert.deepEqual({ is_active, access_token, refresh_token, token_expiry }, { is_active: false, access_token: null, refresh_token: null, token_expiry: "1970-01-01T00:00:00Z" });
  });
}

Deno.test("o Google fora do ar não desconecta ninguém", async () => {
  const banco = comTokenVelho(() => new Response("Service Unavailable", { status: 503 }));
  await sincronizar({}, LOGADO);
  assert.equal(banco.tabelas.email_connections[0].is_active, true);
  assert.equal(banco.tabelas.email_connections[0].refresh_token, "renova");
});

Deno.test("conectou de novo enquanto o servidor renovava a de antes: a conexão nova fica", async () => {
  const banco = comTokenVelho(() => {
    banco.tabelas.email_connections[0].refresh_token = "novo";
    return ACABOU();
  });
  await sincronizar({}, LOGADO);
  assert.equal(banco.tabelas.email_connections[0].is_active, true);
});

Deno.test("enviar também descobre que o acesso acabou, e diz o que fazer (INT-9)", async () => {
  const banco = comTokenVelho(ACABOU, false);
  const r = await enviar({ to: "ana@cliente.com", subject: "Oi", body_html: "Oi" }, LOGADO);
  assert.match(String(r.corpo.error), /^A conexão com o Gmail venceu\./);
  assert.equal(banco.tabelas.email_connections[0].is_active, false);
});
