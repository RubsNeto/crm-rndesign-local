// Sincroniza mensagens recentes do Gmail do usuário para a tabela emails.
//
// Lista as mensagens dos últimos 7 dias, extrai remetente/assunto/corpo, casa o
// contato pelo e-mail da outra ponta e grava. O id da linha sai do id da mensagem
// no Gmail: a que já está em `emails`, inclusive a enviada pelo CRM, não entra de novo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { acessoAcabou, getValidAccessToken, type GmailConnection } from "../_shared/google.ts";
import { contatoPorEmail } from "../_shared/contatoPorEmail.ts";
import { servir } from "../_shared/distribuicao.ts";
import { corpoDaMensagem, dataDaMensagem, enderecosDoCabecalho, idDoEmailDoGmail } from "../_shared/emailDoGmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function header(headers: { name: string; value: string }[], name: string): string {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

const CONEXAO_VENCIDA = "A conexão com o Gmail venceu. Conecte a conta de novo.";
const NAO_SINCRONIZOU = "Não foi possível sincronizar com o Gmail. Tente de novo em instantes.";

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Ativo, aprovado e com org (_shared/usuario.ts).
    const sessao = await usuarioAtivo(req, admin);
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
    const user = { id: sessao.usuario.userId };

    const { data: conn } = await admin
      .from("email_connections")
      .select("id, org_id, user_id, email, access_token, refresh_token, token_expiry")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!conn) return json({ error: "Nenhuma conexão de Gmail ativa" }, 400);

    const token = await getValidAccessToken(admin, conn as GmailConnection);
    if (!token) return json({ error: CONEXAO_VENCIDA }, 400);

    const listResp = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=25&q=" + encodeURIComponent("newer_than:7d"),
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!listResp.ok) {
      console.error(`[gmail-sync] a lista voltou com ${listResp.status}: ${(await listResp.text()).slice(0, 200)}`);
      const venceu = listResp.status === 401 && await acessoAcabou(admin, conn as GmailConnection);
      return venceu ? json({ error: CONEXAO_VENCIDA }, 400) : json({ error: NAO_SINCRONIZOU }, 502);
    }
    const list = await listResp.json();
    const mensagens: { gmail: string; id: string }[] = await Promise.all(
      ((list.messages ?? []) as { id: string }[]).map(async (m) => ({ gmail: m.id, id: await idDoEmailDoGmail(conn.org_id, conn.email, m.id) })),
    );
    const daLista = new Set(mensagens.map((m) => m.id));
    const { data: jaTem, error: erroDaLeitura } = await admin.from("emails").select("id").in("id", [...daLista]);
    if (erroDaLeitura) throw new Error(`não leu o que já está no CRM (código ${erroDaLeitura.code})`);
    const gravadas = new Set((jaTem ?? []).map((e) => e.id));

    let synced = 0;
    for (const ref of mensagens) {
      if (gravadas.has(ref.id)) continue;
      const msgResp = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.gmail}?format=full`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!msgResp.ok) continue;
      const msg = await msgResp.json();
      // O rascunho não foi enviado a ninguém. Quando ele sai, o Gmail dá outro id à mensagem.
      if (msg.labelIds?.includes("DRAFT")) continue;
      const headers = msg.payload?.headers ?? [];

      const caixa = conn.email.toLowerCase();
      const fromEmail = enderecosDoCabecalho(header(headers, "From"))[0] ?? "";
      const para = enderecosDoCabecalho(header(headers, "To"));
      const subject = header(headers, "Subject");
      const sentAt = dataDaMensagem(header(headers, "Date"), msg.internalDate);
      const direction = fromEmail === caixa ? "outbound" : "inbound";
      const counterparty = direction === "outbound" ? para[0] ?? "" : fromEmail;

      // A mesma mensagem, gravada antes de o id ser calculado: mesma conversa e mesmo horário.
      const { data: antigas } = await admin
        .from("emails")
        .select("id")
        .eq("org_id", conn.org_id)
        .eq("thread_id", msg.threadId)
        .eq("sent_at", sentAt)
        .limit(mensagens.length + 1);
      if (antigas?.some((e) => !daLista.has(e.id))) continue;

      const contact = await contatoPorEmail(admin, conn.org_id, counterparty);

      const { error } = await admin.from("emails").insert({
        id: ref.id,
        org_id: conn.org_id,
        user_id: conn.user_id,
        contact_id: contact?.id ?? null,
        direction,
        from_email: fromEmail,
        to_emails: para.length > 0 ? para : [caixa],
        subject,
        body_html: corpoDaMensagem(msg.payload ?? {}),
        thread_id: msg.threadId,
        sent_at: sentAt,
        status: "received",
      });
      // Outra sincronização ao mesmo tempo gravou primeiro: não é erro nem e-mail novo.
      if (error?.code === "23505") continue;
      if (error) throw new Error(`não gravou o e-mail (código ${error.code})`);
      synced++;
    }

    return json({ ok: true, synced });
  } catch (err) {
    // O detalhe fica no log; a tela recebe uma frase fixa.
    console.error("[gmail-sync]", err instanceof Error ? err.message : err);
    return json({ error: NAO_SINCRONIZOU }, 500);
  }
});
