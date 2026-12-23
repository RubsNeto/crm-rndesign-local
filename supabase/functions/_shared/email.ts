// Envio de e-mail da organização, com o provedor escolhido em Configurações > E-mail.
//
// Dois caminhos:
//  - resend: e-mail de sistema (notificações, automações, sequências, testes).
//    Chave no Vault por org (service 'resend'); remetente e domínio em email_settings.
//  - gmail: conta conectada por OAuth. Com `userId`, usa a conexão daquele usuário
//    (resposta pessoal no inbox); sem, a primeira conexão ativa da org (automação).
//
// Toda mensagem enviada entra em `emails` com `provider`, para a linha do tempo.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { acessoAcabou, getValidAccessToken, type GmailConnection } from "./google.ts";
import { assuntoMime, cabecalhosDoEmail } from "./validarEmail.ts";
import { baseDoResend } from "./sandbox.ts";
import { idDoEmailDoGmail } from "./emailDoGmail.ts";
import { GMAIL_VENCEU, recusaDoGmail, recusaDoResend } from "./motivoDoEmail.ts";
import { escolherProvedor, montarRemetente, type ConfiguracaoEmail, type ProvedorEmail } from "./remetente.ts";

export { RESEND_API_PADRAO } from "./sandbox.ts";
export { escolherProvedor, montarRemetente, type ConfiguracaoEmail, type ProvedorEmail };

export interface PedidoEmail {
  orgId: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string | null;
  contactId?: string | null;
  dealId?: string | null;
  /** Usuário que está enviando (resposta no inbox). Sem ele, envio da org. */
  userId?: string | null;
  /** A conversa do Gmail que está sendo respondida. A resposta sai pelo Gmail, mesmo com o Resend ligado. */
  threadId?: string | null;
  /** Só no Resend: repetir o pedido com a mesma chave não manda o e-mail de novo. */
  chaveUnica?: string;
}

export interface ResultadoEmail {
  ok: boolean;
  provider: ProvedorEmail;
  id: string | null;
  threadId?: string | null;
  motivo?: string;
  /** O problema é da conta da empresa (desconectada, sem permissão ou no limite), não deste e-mail. */
  daConta?: boolean;
  /** O provedor não respondeu a tempo: pode ter saído. */
  incerto?: boolean;
}

const ESPERA_MS = 20_000;
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Codifica a mensagem em base64url, como a Gmail API exige. */
function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function lerConfiguracaoEmail(admin: SupabaseClient, orgId: string): Promise<ConfiguracaoEmail | null> {
  const { data } = await admin
    .from("email_settings")
    .select("provider, from_name, from_email, reply_to, api_base")
    .eq("org_id", orgId)
    .maybeSingle();
  return (data as ConfiguracaoEmail | null) ?? null;
}

async function chaveResend(admin: SupabaseClient, orgId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("get_org_api_key", { _org_id: orgId, _service: "resend" });
  if (error) {
    console.error(`[email] chave do Resend indisponível: ${error.message}`);
    return null;
  }
  return typeof data === "string" && data.trim() ? data.trim() : null;
}

type ConexaoGmail = GmailConnection & { email: string; user_id: string };

async function conexaoGmail(admin: SupabaseClient, orgId: string, userId: string | null | undefined): Promise<ConexaoGmail | null> {
  let q = admin
    .from("email_connections")
    .select("id, org_id, user_id, email, access_token, refresh_token, token_expiry")
    .eq("org_id", orgId)
    .eq("is_active", true);
  q = userId ? q.eq("user_id", userId) : q.order("created_at", { ascending: true });
  const { data } = await q.limit(1).maybeSingle();
  if (!data) return null;
  return data as unknown as ConexaoGmail;
}

async function registrar(
  admin: SupabaseClient,
  p: PedidoEmail,
  provider: ProvedorEmail,
  fromEmail: string | null,
  userId: string | null,
  ok: boolean,
  threadId: string | null,
  id?: string,
) {
  const linha = {
    org_id: p.orgId,
    user_id: userId,
    contact_id: p.contactId ?? null,
    deal_id: p.dealId ?? null,
    direction: "outbound",
    provider,
    from_email: fromEmail,
    to_emails: [p.to],
    subject: p.subject,
    body_html: p.html,
    thread_id: threadId,
    sent_at: ok ? new Date().toISOString() : null,
    status: ok ? "sent" : "failed",
  };
  // Com o id que veio do Gmail, a sincronização pode ter gravado primeiro: fica uma linha, a do envio.
  const { error } = await (id
    ? admin.from("emails").upsert({ id, ...linha }, { onConflict: "id" })
    : admin.from("emails").insert(linha));
  if (error) console.error(`[email] envio não registrado em emails: ${error.message}`);
}

async function viaResend(admin: SupabaseClient, p: PedidoEmail, cfg: ConfiguracaoEmail, chave: string): Promise<ResultadoEmail> {
  // SEG-2: a chave do Resend só vai para o Resend ou para a sandbox do e2e.
  const base = baseDoResend(cfg.api_base, Deno.env.get("SUPABASE_URL"));
  const from = montarRemetente(cfg.from_name, cfg.from_email!);
  const resp = await fetch(`${base}/emails`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", Authorization: `Bearer ${chave}`,
      ...(p.chaveUnica ? { "Idempotency-Key": p.chaveUnica } : {}),
    },
    signal: AbortSignal.timeout(ESPERA_MS),
    body: JSON.stringify({
      from,
      to: [p.to],
      subject: p.subject,
      html: p.html,
      ...(p.text ? { text: p.text } : {}),
      ...(p.replyTo ?? cfg.reply_to ? { reply_to: p.replyTo ?? cfg.reply_to } : {}),
    }),
  });
  const corpo = await resp.json().catch(() => ({}));
  const ok = resp.ok;
  await registrar(admin, p, "resend", cfg.from_email, p.userId ?? null, ok, null);
  if (!ok) {
    console.error(`[email] Resend ${resp.status} ${corpo?.name ?? ""}: ${String(corpo?.message ?? "").slice(0, 200)}`);
    return { ok: false, provider: "resend", id: null, ...recusaDoResend(resp.status, corpo) };
  }
  return { ok: true, provider: "resend", id: corpo?.id ?? null };
}

interface ConversaRespondida {
  threadId: string | null;
  /** O Message-ID da última mensagem. Sem ele, quem recebe vê a resposta como e-mail novo. */
  ultima: string | null;
}

/** A conversa como está nesta caixa. A da caixa de outra pessoa da equipe não existe aqui. */
async function conversaNoGmail(token: string, threadId: string): Promise<ConversaRespondida> {
  try {
    const resp = await fetch(`${GMAIL}/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=Message-ID`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(ESPERA_MS),
    });
    // O Gmail recusaria o envio com ela: sai como e-mail novo.
    if (resp.status === 404 || resp.status === 400) return { threadId: null, ultima: null };
    const conversa = await resp.json();
    const cabecalhos: { name: string; value: string }[] = conversa?.messages?.at(-1)?.payload?.headers ?? [];
    const ultima = cabecalhos.find((h) => h.name.toLowerCase() === "message-id")?.value.trim() ?? "";
    // Vem de fora e entra no cabeçalho cru: só no formato "<id>", sem espaço nem quebra.
    return { threadId, ultima: /^<[^\s<>]+>$/.test(ultima) ? ultima : null };
  } catch {
    return { threadId, ultima: null };
  }
}

async function viaGmail(
  admin: SupabaseClient,
  p: PedidoEmail,
  conn: ConexaoGmail,
): Promise<ResultadoEmail> {
  const token = await getValidAccessToken(admin, conn);
  if (!token) {
    await registrar(admin, p, "gmail", conn.email, conn.user_id, false, null);
    return { ok: false, provider: "gmail", id: null, motivo: GMAIL_VENCEU, daConta: true };
  }
  const { threadId: conversa, ultima } = p.threadId ? await conversaNoGmail(token, p.threadId) : { threadId: null, ultima: null };
  const raw = [
    `From: ${conn.email}`,
    `To: ${p.to}`,
    // O assunto já veio sem quebra (cabecalhosDoEmail); fora do ASCII vai em RFC 2047.
    `Subject: ${assuntoMime(p.subject)}`,
    ...(p.replyTo ? [`Reply-To: ${p.replyTo}`] : []),
    ...(ultima ? [`In-Reply-To: ${ultima}`, `References: ${ultima}`] : []),
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "",
    p.html,
  ].join("\r\n");
  const resp = await fetch(`${GMAIL}/messages/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(ESPERA_MS),
    body: JSON.stringify({ raw: toBase64Url(raw), ...(conversa ? { threadId: conversa } : {}) }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    await registrar(admin, p, "gmail", conn.email, conn.user_id, false, conversa);
    console.error(`[email] Gmail ${resp.status}: ${err.slice(0, 200)}`);
    if (resp.status === 401 && await acessoAcabou(admin, conn)) return { ok: false, provider: "gmail", id: null, motivo: GMAIL_VENCEU, daConta: true };
    return { ok: false, provider: "gmail", id: null, ...recusaDoGmail(resp.status, err) };
  }
  const result = await resp.json().catch(() => ({}));
  const threadId = result?.threadId ?? conversa;
  const id = result?.id ? await idDoEmailDoGmail(p.orgId, conn.email, result.id) : undefined;
  await registrar(admin, p, "gmail", conn.email, conn.user_id, true, threadId, id);
  return { ok: true, provider: "gmail", id: result?.id ?? null, threadId };
}

/** Envia pelo provedor da org e registra em `emails`. Nunca lança: devolve `ok: false` com o motivo. */
export async function enviarEmail(admin: SupabaseClient, pedido: PedidoEmail): Promise<ResultadoEmail> {
  // Dado de fora (contato, formulário) chega aqui pelos dispatchers: destino
  // sujo é recusado e o assunto perde a quebra, para o Gmail não ganhar Bcc.
  const cab = cabecalhosDoEmail(pedido);
  if (!cab.ok) return { ok: false, provider: "gmail", id: null, motivo: cab.motivo };
  const p: PedidoEmail = { ...pedido, to: cab.to, replyTo: cab.replyTo, subject: cab.subject };
  const cfg = await lerConfiguracaoEmail(admin, p.orgId);
  const chave = cfg?.provider === "resend" ? await chaveResend(admin, p.orgId) : null;
  const conn = await conexaoGmail(admin, p.orgId, p.userId);
  const provedor = escolherProvedor(cfg, !!chave, !!conn, !!p.threadId);
  try {
    if (provedor === "resend" && cfg && chave) return await viaResend(admin, p, cfg, chave);
    if (provedor === "gmail" && conn) return await viaGmail(admin, p, conn);
  } catch (e) {
    console.error(`[email] ${provedor} não respondeu: ${e instanceof Error ? e.message : e}`);
    return { ok: false, provider: provedor!, id: null, motivo: "O serviço de e-mail não respondeu.", incerto: true };
  }
  return {
    daConta: true,
    ok: false,
    provider: cfg?.provider ?? "gmail",
    id: null,
    motivo: cfg?.provider === "resend"
      ? "Resend sem chave ou sem remetente configurado em Configurações > E-mail"
      : "Nenhuma conta de e-mail conectada em Configurações > E-mail",
  };
}
