// Webhook público do Zernio (multicanal: WhatsApp, Instagram, Messenger, Telegram...).
//
// Recebe as mensagens dos clientes, as que a equipe enviou por fora do CRM, os
// status de entrega e a situação de cada conta. O que fazer com cada mensagem está
// em _shared/mensagemRecebida.ts e _shared/enviadaPorFora.ts, igual para os três
// provedores; aqui fica só o formato do Zernio.
//
// Endpoint público (verify_jwt=false). A segurança vem de: (1) resolver a org pelo
// profileId da conta; e (2) conferir a assinatura X-Zernio-Signature (HMAC-SHA256 do
// corpo, em hexadecimal). O secret é gravado pelo zernio-register-webhook no mesmo
// momento em que o webhook é cadastrado no Zernio, então toda org que recebe
// eventos tem um. Sem ele não há como provar que veio do Zernio.
//
// Reentrega: até 7 tentativas com o mesmo id de mensagem, e a repetida é
// reconhecida por ele.
//
// conversation.started fica de fora: a conversa nasce com a primeira mensagem. O
// evento vem também quando foi a empresa que chamou alguém pelo celular, e um
// parente de quem atende viraria lead.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { baixarBinario } from "../_shared/audio.ts";
import { garantirContaZernio } from "../_shared/canal.ts";
import { servir } from "../_shared/distribuicao.ts";
import { registrarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { horaDaMensagem, no } from "../_shared/mensagemDaConversa.ts";
import { completarRecebida, gravarRecebida, type Recebida } from "../_shared/mensagemRecebida.ts";
import { anuncioDoZernio } from "../_shared/origemDoLead.ts";
import {
  destinatarioDaZernio, enviadaPelaZernio, idDoItem, lerMensagemZernio, pessoaDaZernio,
} from "../_shared/mensagemZernio.ts";
import { motivoDaRede } from "../_shared/motivoDaFalha.ts";
import { EM_ORDEM, gravarEstado, quedaNoZernio } from "../_shared/saudeCanal.ts";
import { hmacSha256Hex, iguais } from "../_shared/seguranca.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";
import { aplicarStatus } from "../_shared/statusDaMensagem.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function responder(body: unknown = { received: true }, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

interface Mensagem {
  id?: string;
  platformMessageId?: string;
  platform?: string;
  conversationId?: string;
  sentAt?: string;
  sender?: unknown;
}

const dataDe = (iso: string | undefined) => {
  const data = new Date(iso ?? "");
  return Number.isNaN(data.getTime()) ? null : data;
};
/** Fotos da mesma mensagem ficam na ordem em que vieram. */
const maisUm = (data: Date, posicao: number) => new Date(data.getTime() + posicao);

servir(async (req) => {
  const chegouEm = new Date();
  if (req.method !== "POST") return responder();

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const rawBody = await req.text();
  let body: Record<string, unknown>;
  try { body = JSON.parse(rawBody); } catch { return responder({ ignored: "corpo inválido" }); }

  const evento = String(body.event ?? "");
  const conta = (no(body.account) ?? {}) as { profileId?: string; accountId?: string; id?: string; platform?: string; disconnectionType?: string };
  const contaNoZernio = conta.accountId ?? conta.id ?? null;

  // Resolve a org pelo profile: `account.profileId` (payloads do inbox) ou o
  // `profiles[]` de topo (doc multi-tenant) — a doc mostra os dois formatos.
  const profilesTopo = Array.isArray(body.profiles) ? body.profiles as { id?: string }[] : [];
  const profileId = conta.profileId ?? profilesTopo[0]?.id;
  if (!profileId) return responder({ ignored: "sem profileId" });

  // `limit`: um profile cadastrado em duas orgs não pode derrubar a entrega (fica o log).
  const { data: configs, error: erroConfig } = await admin
    .from("zernio_configs")
    .select("org_id, webhook_secret, api_key")
    .eq("profile_id", profileId)
    .order("updated_at", { ascending: false })
    .limit(2);
  if (erroConfig) {
    console.error(`[zernio] não deu para achar o profile: ${erroConfig.message}`);
    return responder({ error: "falha ao resolver o profile" }, 500);
  }
  if ((configs?.length ?? 0) > 1) console.error(`[zernio] profile ${profileId} cadastrado em mais de uma organização; usando o mais recente`);
  const config = configs?.[0] as { org_id: string; webhook_secret: string | null; api_key: string | null } | undefined;
  if (!config) return responder({ ignored: "profile desconhecido" });
  const orgId = config.org_id;

  const assinatura = (req.headers.get("X-Zernio-Signature") ?? "").replace(/^sha256=/i, "").trim().toLowerCase();
  if (!config.webhook_secret || !iguais(assinatura, await hmacSha256Hex(config.webhook_secret, rawBody))) {
    console.error(`[zernio] assinatura ${config.webhook_secret ? "inválida" : "sem secret cadastrado"} (org ${orgId})`);
    return responder({ error: "assinatura inválida" }, 401);
  }
  // Amostra do botão de teste do painel do Zernio: não é um cliente.
  if (body.test === true) return responder({ test: true });

  if (evento === "account.connected" || evento === "account.disconnected") {
    // Conta que o CRM ainda não tem entra quando a tela de Canais lista as do Zernio.
    const { data: noCrm } = await admin.from("channel_accounts").select("id")
      .eq("org_id", orgId).eq("zernio_account_id", contaNoZernio ?? "").maybeSingle();
    if (noCrm) await gravarEstado(admin, noCrm.id as string, evento === "account.connected" ? EM_ORDEM : quedaNoZernio(conta.disconnectionType));
    return responder();
  }

  const mensagem = (no(body.message) ?? {}) as Mensagem;
  const conversa = (no(body.conversation) ?? {}) as { id?: string };
  const canal = mensagem.platform ?? conta.platform ?? "whatsapp";

  if (evento === "message.delivered" || evento === "message.read" || evento === "message.failed") {
    await aplicarStatus(
      admin, orgId, [mensagem.platformMessageId, mensagem.id], evento.slice("message.".length), motivoDaRede(canal, body.error),
    );
    return responder();
  }

  const enviada = evento === "message.sent" ? enviadaPelaZernio(mensagem) : null;
  if (evento !== "message.received" && !enviada) return responder({ ignored: evento });

  const itens = lerMensagemZernio(mensagem, body.metadata);
  if (itens.length === 0) return responder({ ignored: "mensagem sem texto nem mídia" });

  // Conta de canal da plataforma pela qual a mensagem passou (Instagram,
  // WhatsApp...): criada aqui na primeira mensagem, se a listagem ainda não criou.
  const contaId = contaNoZernio ? await garantirContaZernio(admin, orgId, contaNoZernio, canal, null) : null;
  // Conta desligada em Configurações não recebe (a tela promete isso).
  if (contaId) {
    const { data: ligada } = await admin.from("channel_accounts").select("is_active").eq("id", contaId).maybeSingle();
    if (ligada?.is_active === false) return responder({ ignored: "conta desligada" });
  }

  // O arquivo do WhatsApp sai do próprio Zernio, que exige a chave. Os outros
  // canais mandam o link direto do serviço deles: a chave não vai para lá.
  const baixar = (url: string | null) => async () => {
    if (!url) return null;
    const doZernio = /^https:\/\/([\w-]+\.)*zernio\.com\//i.test(url);
    return await baixarBinario(url, doZernio && config.api_key ? { Authorization: `Bearer ${config.api_key}` } : {});
  };
  const comum = {
    orgId, provider: "zernio" as const, canal, contaId, conversaNoProvedor: conversa.id ?? mensagem.conversationId ?? null,
  };
  const enviadaEm = dataDe(mensagem.sentAt);

  if (enviada) {
    const { endereco, idNoCanal } = destinatarioDaZernio(conversa);
    await depoisDaResposta(Promise.all(itens.map(({ lida, url }, i) => registrarEnviadaPorFora(admin, {
      ...comum, ...enviada, destinatario: endereco, idNoCanal, lida, baixar: baixar(url),
      ids: [mensagem.platformMessageId, mensagem.id].filter((id) => !!id).map((id) => idDoItem(id!, i)!),
      quando: maisUm(horaDaMensagem(enviadaEm, chegouEm), i),
    }))));
    return responder();
  }

  const pessoa = pessoaDaZernio(mensagem.sender);
  if (!pessoa.endereco) return responder({ ignored: "mensagem sem remetente" });
  const pendentes: Promise<unknown>[] = [];
  for (const [i, { lida, url }] of itens.entries()) {
    const recebida: Recebida = {
      ...comum, remetente: pessoa.endereco, idNoCanal: pessoa.idNoCanal, nome: pessoa.nome, id: idDoItem(mensagem.id ?? null, i), lida,
      anuncio: i === 0 ? anuncioDoZernio(body.metadata) : null,
      enviadaEm: enviadaEm && maisUm(enviadaEm, i), chegouEm: maisUm(chegouEm, i), baixar: baixar(url),
    };
    try {
      const gravada = await gravarRecebida(admin, recebida);
      if (gravada) pendentes.push(completarRecebida(admin, recebida, gravada));
    } catch (e) {
      // 500 faz o Zernio entregar de novo. O que já entrou é reconhecido e não repete.
      console.error(`[zernio] mensagem ${mensagem.id ?? "?"}: ${e instanceof Error ? e.message : e}`);
      await depoisDaResposta(Promise.allSettled(pendentes));
      return responder({ error: "falha ao gravar a mensagem" }, 500);
    }
  }
  await depoisDaResposta(Promise.allSettled(pendentes));
  return responder();
});
