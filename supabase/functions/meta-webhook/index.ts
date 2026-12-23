// Webhook público da WhatsApp Cloud API (Meta).
//
// GET  → verificação do webhook (hub.challenge) contra o verify token da
//        organização (meta_configs.webhook_verify_token, exibido no setup).
// POST → o que a Meta manda sobre um número: mensagens recebidas, mensagens que a
//        equipe enviou pelo aplicativo no mesmo número, status das enviadas
//        (sent/delivered/read/failed) e erros de conta. Resolve a instância pelo
//        phone_number_id, confere a assinatura X-Hub-Signature-256 com o App
//        Secret dessa instância, e só então grava. O que fazer com cada mensagem
//        está em _shared/mensagemRecebida.ts e _shared/enviadaPorFora.ts, igual
//        para os três provedores; aqui fica só o formato da Meta.
//
// Regras da Meta que este arquivo cumpre (developers.facebook.com/docs/graph-api/webhooks):
// - responder 200 rápido: contato, conversa e mensagem são gravados em linha
//   (rápido); download de mídia, transcrição, lead score e IA vão para depois;
// - reentregas por até 36 h com o MESMO id de mensagem, reconhecidas por ele;
// - assinatura: HMAC-SHA256 do corpo BRUTO com o App Secret, comparação em
//   tempo constante, nada gravado antes de bater.
//
// Antes o GET dependia de um secret de ambiente que nunca foi cadastrado (a
// verificação no painel da Meta falhava sempre) e o POST aceitava qualquer corpo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { hmacSha256Hex, iguais } from "../_shared/seguranca.ts";
import { baixarBinario } from "../_shared/audio.ts";
import { GRAPH_API } from "../_shared/canal.ts";
import { servir } from "../_shared/distribuicao.ts";
import { registrarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { motivoDaMeta } from "../_shared/motivoDaFalha.ts";
import { dataEmSegundos, horaDaMensagem } from "../_shared/mensagemDaConversa.ts";
import { lerMensagemMeta, pessoaDaMeta } from "../_shared/mensagemMeta.ts";
import { completarRecebida, gravarRecebida, type Recebida } from "../_shared/mensagemRecebida.ts";
import { anuncioDaMeta } from "../_shared/origemDoLead.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";
import { aplicarStatus } from "../_shared/statusDaMensagem.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function ok(body: unknown = { received: true }) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

const erro = (texto: string, status: number) =>
  new Response(JSON.stringify({ error: texto }), { status, headers: { "Content-Type": "application/json" } });

/**
 * Resolve e baixa uma mídia da Graph API: primeiro o GET do id devolve a URL
 * temporária (vale 5 minutos), depois o download exige o mesmo access token.
 */
async function baixarMidiaMeta(
  mediaId: string,
  accessToken: string,
): Promise<{ bytes: Uint8Array; mimetype: string } | null> {
  try {
    const metaResp = await fetch(`${GRAPH_API}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!metaResp.ok) {
      console.error(`[meta] mídia ${mediaId} não resolvida [${metaResp.status}]: ${(await metaResp.text()).slice(0, 300)}`);
      return null;
    }
    const meta = await metaResp.json().catch(() => ({}));
    if (!meta?.url) {
      console.error(`[meta] mídia ${mediaId} sem url no retorno.`);
      return null;
    }
    const baixado = await baixarBinario(meta.url as string, {
      Authorization: `Bearer ${accessToken}`,
    });
    if (!baixado) return null;
    return { bytes: baixado.bytes, mimetype: (meta.mime_type as string) ?? baixado.mimetype };
  } catch (err) {
    console.error("[meta] falha ao baixar mídia:", err instanceof Error ? err.message : err);
    return null;
  }
}

interface Instancia { id: string; org_id: string; access_token: string; app_secret: string | null; is_active: boolean }

servir(async (req) => {
  const chegouEm = new Date();
  const url = new URL(req.url);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);

  // Verificação do webhook.
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token) {
      const { data: dono } = await admin
        .from("meta_configs").select("id").eq("webhook_verify_token", token).limit(1).maybeSingle();
      if (dono) {
        await admin.from("meta_configs").update({ webhook_verified: true }).eq("id", dono.id);
        return new Response(challenge ?? "", { status: 200 });
      }
    }
    return new Response("Forbidden", { status: 403 });
  }

  if (req.method !== "POST") return ok();

  const rawBody = await req.text();
  // deno-lint-ignore no-explicit-any
  let body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { body = JSON.parse(rawBody); } catch { return ok({ ignored: "corpo inválido" }); }

  // A Meta assina o corpo inteiro com o App Secret. Cada App Secret é checado
  // uma vez por requisição, mesmo com várias mensagens no mesmo corpo.
  const assinatura = (req.headers.get("X-Hub-Signature-256") ?? "").replace(/^sha256=/, "");
  const conferidas = new Map<string, boolean>();
  const assinaturaValida = async (appSecret: string | null) => {
    if (!appSecret || !assinatura) return false;
    if (!conferidas.has(appSecret)) {
      conferidas.set(appSecret, iguais(assinatura, await hmacSha256Hex(appSecret, rawBody)));
    }
    return conferidas.get(appSecret)!;
  };

  const pendentes: Promise<unknown>[] = [];

  // Estrutura: entry[].changes[].value.{ metadata.phone_number_id, contacts, messages, message_echoes, statuses, errors }
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const phoneNumberId: string = value.metadata?.phone_number_id ?? "";
      const messages = value.messages ?? [];
      // Campo smb_message_echoes: o que a equipe mandou pelo aplicativo do WhatsApp
      // Business, quando o número funciona nos dois lugares. Envio pela API não vem aqui.
      const enviadas = value.message_echoes ?? [];
      const statuses = value.statuses ?? [];
      const erros = value.errors ?? [];
      if (!phoneNumberId || messages.length + enviadas.length + statuses.length + erros.length === 0) continue;

      // Número desligado em Configurações não recebe: 200 e nada gravado.
      // `limit` em vez de maybeSingle puro: um phone_number_id repetido em
      // duas orgs não pode derrubar a entrega (fica o log).
      const { data: instancias, error: erroInst } = await admin
        .from("meta_configs")
        .select("id, org_id, access_token, app_secret, is_active")
        .eq("phone_number_id", phoneNumberId)
        .order("created_at", { ascending: false })
        .limit(2);
      if (erroInst) {
        console.error(`[meta] não deu para achar o número ${phoneNumberId}: ${erroInst.message}`);
        return erro("falha ao resolver o número", 500);
      }
      if ((instancias?.length ?? 0) > 1) console.error(`[meta] phone_number_id ${phoneNumberId} cadastrado em mais de uma organização; usando o mais recente`);
      const instance = instancias?.[0] as Instancia | undefined;
      if (!instance) continue;
      if (!(await assinaturaValida(instance.app_secret))) {
        console.error(
          `[meta] assinatura ${instance.app_secret ? "inválida" : "sem App Secret cadastrado"} ` +
          `para o número ${phoneNumberId}; evento descartado`,
        );
        return erro("Assinatura inválida", 401);
      }
      if (!instance.is_active) continue;

      const orgId = instance.org_id;

      // Erros de conta/app (não ligados a uma mensagem): só o log explica depois
      // por que nada chega.
      for (const e of erros) {
        console.error(`[meta] erro no número ${phoneNumberId}: ${e.code} ${e.title ?? ""} — ${e.error_data?.details ?? e.message ?? ""}`);
      }
      for (const st of statuses) {
        const falha = st.errors?.[0];
        if (falha) console.error(`[meta] mensagem ${st.id} falhou: ${falha.code} ${falha.title ?? ""} — ${falha.error_data?.details ?? falha.message ?? ""}`);
        await aplicarStatus(admin, orgId, [st.id], String(st.status ?? ""), motivoDaMeta(falha?.code, falha?.error_data?.details));
      }
      if (messages.length + enviadas.length === 0) continue;

      // Conta de canal deste número: a conversa nasce ligada a ela (ver _shared/canal.ts).
      const { data: conta } = await admin.from("channel_accounts").select("id").eq("meta_config_id", instance.id).maybeSingle();
      const comum = {
        orgId, provider: "meta_official" as const, canal: "whatsapp", contaId: (conta?.id as string | undefined) ?? null,
      };
      const baixar = (arquivoId: string | null) => async () => (arquivoId ? await baixarMidiaMeta(arquivoId, instance.access_token) : null);

      for (const msg of messages) {
        const pessoa = pessoaDaMeta(msg, value.contacts);
        const mensagem = lerMensagemMeta(msg);
        if (!pessoa.endereco || !mensagem) continue;
        const recebida: Recebida = {
          ...comum, remetente: pessoa.endereco, idNoCanal: pessoa.idNoCanal, nome: pessoa.nome, id: msg.id ?? null,
          lida: mensagem.lida, anuncio: anuncioDaMeta(msg.referral), enviadaEm: dataEmSegundos(msg.timestamp), chegouEm,
          baixar: baixar(mensagem.arquivoId),
        };
        try {
          const gravada = await gravarRecebida(admin, recebida);
          if (gravada) pendentes.push(completarRecebida(admin, recebida, gravada));
        } catch (e) {
          // 500 faz a Meta entregar de novo. O que já entrou é reconhecido e não
          // repete; o que ficou pendente termina assim mesmo.
          console.error(`[meta] mensagem ${msg.id ?? "?"}: ${e instanceof Error ? e.message : e}`);
          await depoisDaResposta(Promise.allSettled(pendentes));
          return erro("falha ao gravar a mensagem", 500);
        }
      }

      for (const eco of enviadas) {
        const pessoa = pessoaDaMeta(eco, value.contacts, "to");
        const mensagem = lerMensagemMeta(eco, "to");
        if (!pessoa.endereco || !mensagem || !eco.id) continue;
        pendentes.push(registrarEnviadaPorFora(admin, {
          ...comum, destinatario: pessoa.endereco, idNoCanal: pessoa.idNoCanal, ids: [eco.id], lida: mensagem.lida,
          origem: "celular", dePessoa: true, quando: horaDaMensagem(dataEmSegundos(eco.timestamp), chegouEm), baixar: baixar(mensagem.arquivoId),
        }).catch((e) => console.error(`[meta] enviada ${eco.id}: ${e instanceof Error ? e.message : e}`)));
      }
    }
  }

  // 200 agora; o lento segue rodando.
  await depoisDaResposta(Promise.allSettled(pendentes));
  return ok();
});
