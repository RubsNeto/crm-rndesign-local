// deno test --allow-env --allow-read supabase/functions/send-email/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, usarBanco, type Linha } from "../../../src/test/functionDeTeste.ts";
import { caixaDoGmail, contaDeEmail, mensagem, rpcsDoEmail } from "../../../src/test/gmailDeTeste.ts";
import { idDoEmailDoGmail } from "../_shared/emailDoGmail.ts";

const enviar = await carregarFunction(() => import("./index.ts"));
const EU = "eu@empresa.com";
const ANA = "11111111-1111-4111-8111-111111111111";
const BIA = "22222222-2222-4222-8222-222222222222";
const contatos = (): Linha[] => [
  { id: ANA, org_id: "org-1", email: "Ana@Cliente.com", first_name: "Ana & Cia", merged_into_id: null, company: { name: "Padaria" } },
  { id: BIA, org_id: "org-1", email: "bia@cliente.com", first_name: "Bia", merged_into_id: null, company: null },
];
const resend = { email_settings: [{ org_id: "org-1", provider: "resend", from_name: "Empresa", from_email: "contato@empresa.com" }] };

function cenario({ tabelas = {}, mensagens = [], admin = true, comResend = false, enxerga = () => true }: {
  tabelas?: Record<string, Linha[]>; mensagens?: ReturnType<typeof mensagem>[]; admin?: boolean; comResend?: boolean; enxerga?: (l: Linha) => boolean;
} = {}) {
  const gmail = caixaDoGmail(EU, mensagens);
  const banco = usarBanco(
    { ...contaDeEmail(EU), emails: [], contacts: contatos(), ...(comResend ? resend : {}), ...tabelas },
    { rpcs: rpcsDoEmail({ admin, resend: comResend }), rede: gmail.rede, carteira: (_t, l) => enxerga(l) },
  );
  return { gmail, banco };
}
const mandar = (corpo: Record<string, unknown>) => enviar({ to: "ana@cliente.com", subject: "Proposta", body_html: "Oi", ...corpo }, { Authorization: "Bearer sessao" });
const corpoDo = (raw: string) => raw.split("\r\n\r\n")[1];

Deno.test("o texto digitado chega com as quebras de linha e sem perder o que parece tag", async () => {
  const { gmail, banco } = cenario();
  await mandar({ body_html: "Oi, Ana.\n\nPreço < 100, fale com Bia <bia@cliente.com>" });
  const html = "<p>Oi, Ana.<br><br>Preço &lt; 100, fale com Bia &lt;bia@cliente.com&gt;</p>";
  assert.equal(corpoDo(gmail.enviados[0].raw), html);
  assert.equal(banco.tabelas.emails[0].body_html, html);
});

Deno.test("o modelo em HTML vai como está, com as variáveis do contato no texto e no assunto", async () => {
  const { gmail } = cenario();
  await mandar({ subject: "Oi, {{contact.first_name}}", body_html: "<p>Olá, {{contact.first_name}} da {{company.name}}.</p>\n<p>Segue.</p>" });
  assert.match(gmail.enviados[0].raw, /^Subject: Oi, Ana & Cia\r$/m);
  // O nome entra escapado: pode ter vindo de um formulário público.
  assert.equal(corpoDo(gmail.enviados[0].raw), "<p>Olá, Ana &amp; Cia da Padaria.</p>\n<p>Segue.</p>");
});

Deno.test("para quem não é contato, a variável some em vez de ir crua para o cliente", async () => {
  const { gmail } = cenario({ tabelas: { contacts: [] } });
  await mandar({ subject: "{{contact.first_name}}", body_html: "<p>Olá {{contact.first_name}}, tudo bem?</p>" });
  assert.match(gmail.enviados[0].raw, /^Subject: Sem assunto\r$/m);
  assert.equal(corpoDo(gmail.enviados[0].raw), "<p>Olá, tudo bem?</p>");
});

Deno.test("quem só digitou o endereço: o e-mail entra no histórico do contato que tem ele", async () => {
  const { banco } = cenario();
  await mandar({ to: "ana@cliente.com" });
  assert.equal(banco.tabelas.emails[0].contact_id, ANA);
});

Deno.test("o contato que veio no pedido vale mais que o do endereço", async () => {
  const { banco } = cenario();
  await mandar({ to: "ana@cliente.com", contact_id: BIA });
  assert.equal(banco.tabelas.emails[0].contact_id, BIA);
});

Deno.test("endereço de um contato de outra pessoa da equipe: sai, sem entrar no histórico nem usar o nome dele", async () => {
  const { banco, gmail } = cenario({ admin: false, enxerga: (l) => l.id !== ANA });
  const r = await mandar({ body_html: "<p>Oi {{contact.first_name}}.</p>" });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(banco.tabelas.emails[0].contact_id, null);
  assert.equal(corpoDo(gmail.enviados[0].raw), "<p>Oi.</p>");
});

Deno.test("escolher o contato de outra pessoa da equipe continua recusado", async () => {
  const { gmail } = cenario({ admin: false, enxerga: (l) => l.id !== ANA });
  assert.equal((await mandar({ contact_id: ANA })).status, 403);
  assert.equal(gmail.enviados.length, 0);
});

Deno.test("a resposta entra na conversa, dos dois lados", async () => {
  const { gmail, banco } = cenario({ mensagens: [mensagem("m1", { threadId: "t1" })] });
  const r = await mandar({ subject: "Re: Proposta", thread_id: "t1" });
  assert.equal(r.corpo.thread_id, "t1");
  assert.equal(gmail.enviados[0].threadId, "t1");
  // Sem estes dois, o programa de quem recebe mostra a resposta como e-mail novo.
  assert.match(gmail.enviados[0].raw, /^In-Reply-To: <m1@mail\.gmail\.com>\r$/m);
  assert.match(gmail.enviados[0].raw, /^References: <m1@mail\.gmail\.com>\r$/m);
  assert.equal(banco.tabelas.emails[0].thread_id, "t1");
});

Deno.test("a sincronização gravou o e-mail antes de o envio terminar: fica uma linha, com o contato e como enviado", async () => {
  const gmail = caixaDoGmail(EU);
  const banco = usarBanco({ ...contaDeEmail(EU), emails: [], contacts: contatos() }, {
    rpcs: rpcsDoEmail(), unicas: { emails: [["id"]] },
    rede: async (url, pedido) => {
      const resposta = await gmail.rede(url, pedido);
      if (url.endsWith("/messages/send")) banco.tabelas.emails.push({ id: await idDoEmailDoGmail("org-1", EU, "enviado1"), contact_id: null, status: "received" });
      return resposta;
    },
  });
  await mandar({});
  assert.deepEqual(banco.tabelas.emails.map((e) => [e.contact_id, e.status]), [[ANA, "sent"]]);
});

Deno.test("com o Resend ligado, a resposta de uma conversa do Gmail sai pelo Gmail; o e-mail novo, pelo Resend", async () => {
  const { gmail, banco } = cenario({ comResend: true, mensagens: [mensagem("m1", { threadId: "t1" })] });
  assert.equal((await mandar({ thread_id: "t1" })).corpo.provider, "gmail");
  assert.equal((await mandar({})).corpo.provider, "resend");
  assert.equal(gmail.enviados.length, 1);
  assert.deepEqual(banco.tabelas.emails.map((e) => e.from_email), [EU, "contato@empresa.com"]);
});

Deno.test("conversa da caixa de outra pessoa da equipe: a resposta sai como e-mail novo, em vez de ser recusada", async () => {
  const { gmail } = cenario({ mensagens: [mensagem("m1", { threadId: "t1" })] });
  const r = await mandar({ thread_id: "de-outra-caixa" });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(gmail.enviados[0].threadId, undefined);
  assert.doesNotMatch(gmail.enviados[0].raw, /In-Reply-To/);
});

Deno.test("Message-ID torto não vira cabeçalho do e-mail", async () => {
  const torta = mensagem("m1", { threadId: "t1" });
  torta.payload.headers = [{ name: "Message-ID", value: "<a@b>\r\nBcc: espiao@x.com" }];
  const { gmail } = cenario({ mensagens: [torta] });
  await mandar({ thread_id: "t1" });
  assert.equal(gmail.enviados[0].threadId, "t1");
  assert.doesNotMatch(gmail.enviados[0].raw, /Bcc|In-Reply-To/);
});
