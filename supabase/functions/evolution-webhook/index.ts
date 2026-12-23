// Webhook público da Evolution API.
//
// Recebe eventos do servidor Evolution: atualização de conexão/QR, mensagens
// recebidas e mensagens que a equipe enviou pelo celular. O que fazer com cada
// mensagem está em _shared/mensagemRecebida.ts e _shared/enviadaPorFora.ts, igual
// para os três provedores; aqui fica só o formato da Evolution.
//
// Endpoint público (a Evolution não assina o que envia). A prova de origem é o
// token que o evolution-connect grava para cada instância
// (evolution_configs.webhook_token): vem no header x-webhook-token ou no
// `?token=` da URL. A instância é achada PELO TOKEN, nunca pelo nome: o nome
// aparece em tela e em log, repete entre organizações e bastava ele para
// injetar mensagem falsa ou derrubar a entrega de outra org. Token ausente,
// errado ou de instância desconhecida: o mesmo 401, sem dizer qual.
//
// Reentrega: a Evolution tenta de novo quando não recebe 200 a tempo, com o
// mesmo key.id, e a mensagem repetida é reconhecida por ele. O 200 sai assim que
// a mensagem está gravada; o que demora roda depois.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { iguais } from "../_shared/seguranca.ts";
import { base64ParaBytes } from "../_shared/audio.ts";
import { servir } from "../_shared/distribuicao.ts";
import { registrarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { HEADER_TOKEN_WEBHOOK, TEMPO_MIDIA_MS, qrDaResposta, rotaDaInstancia } from "../_shared/evolution.ts";
import { dataEmSegundos, horaDaMensagem } from "../_shared/mensagemDaConversa.ts";
import { enderecoDaMensagem, lerMensagemEvolution, origemDaEnviada } from "../_shared/mensagemEvolution.ts";
import { completarRecebida, gravarRecebida, type Recebida } from "../_shared/mensagemRecebida.ts";
import { anuncioDaEvolution } from "../_shared/origemDoLead.ts";
import { gravarEstado, quedaDaEvolution } from "../_shared/saudeCanal.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function ok(body: unknown = { received: true }) {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

/**
 * Baixa o binário de uma mídia pela própria Evolution.
 *
 * A URL do payload vem criptografada (mediaKey); descriptografar na mão é
 * frágil e desnecessário — a Evolution expõe o endpoint que devolve o base64
 * já decifrado.
 */
async function baixarMidiaEvolution(
  serverUrl: string,
  apiKey: string,
  instanceName: string,
  mensagemOriginal: unknown,
): Promise<{ bytes: Uint8Array; mimetype: string } | null> {
  try {
    const resp = await fetch(rotaDaInstancia(serverUrl, "/chat/getBase64FromMediaMessage", instanceName), {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: apiKey },
      body: JSON.stringify({ message: mensagemOriginal, convertToMp4: false }),
      signal: AbortSignal.timeout(TEMPO_MIDIA_MS),
    });
    if (!resp.ok) {
      console.error(`[evolution] getBase64FromMediaMessage recusou [${resp.status}]: ${(await resp.text()).slice(0, 300)}`);
      return null;
    }
    const data = await resp.json().catch(() => ({}));
    const base64 = data?.base64 ?? data?.data?.base64;
    if (typeof base64 !== "string" || !base64) {
      console.error("[evolution] resposta de mídia sem base64:", JSON.stringify(data).slice(0, 300));
      return null;
    }
    return {
      bytes: base64ParaBytes(base64),
      mimetype: data?.mimetype ?? data?.data?.mimetype ?? "audio/ogg",
    };
  } catch (err) {
    console.error("[evolution] falha ao baixar mídia:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Foto de perfil do contato, buscada no próprio WhatsApp.
 *
 * A URL do CDN (`pps.whatsapp.net`) vem com prazo de validade embutido, então
 * não basta gravar uma vez: `avatar_synced_at` diz quando revalidar. Uma semana
 * é o meio-termo entre foto velha e uma chamada extra a cada mensagem.
 *
 * Nada aqui pode derrubar o recebimento da mensagem — é enfeite. Por isso todo
 * o corpo é best-effort: falhou, segue sem foto e tenta de novo na próxima.
 */
const AVATAR_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function sincronizarFoto(
  admin: SupabaseClient,
  instance: { server_url: string; api_key: string; instance_name: string },
  contactId: string,
  phone: string,
) {
  try {
    const { data: contato } = await admin.from("contacts").select("avatar_synced_at").eq("id", contactId).maybeSingle();
    const sincronizadoEm = contato?.avatar_synced_at as string | null | undefined;
    if (sincronizadoEm && Date.now() - new Date(sincronizadoEm).getTime() < AVATAR_TTL_MS) return;

    const resp = await fetch(
      rotaDaInstancia(instance.server_url, "/chat/fetchProfilePictureUrl", instance.instance_name),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: instance.api_key },
        body: JSON.stringify({ number: phone }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!resp.ok) return;

    const corpo = await resp.json().catch(() => null);
    const url: string | null = corpo?.profilePictureUrl ?? null;

    // Contato sem foto no WhatsApp também é resposta: grava o carimbo para não
    // perguntar de novo a cada mensagem que ele mandar.
    await admin
      .from("contacts")
      .update({ avatar_url: url, avatar_synced_at: new Date().toISOString() })
      .eq("id", contactId);
  } catch (_) {
    // silencioso de propósito: ver o comentário acima
  }
}

servir(async (req) => {
  const chegouEm = new Date();
  if (req.method !== "POST") return ok();

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const body = await req.json().catch(() => ({}));

  const event: string = body.event ?? body.type ?? "";
  const instanceName: string = body.instance ?? body.instanceName ?? "";
  const data = body.data ?? {};

  const naoAutorizado = () =>
    new Response(JSON.stringify({ error: "Token do webhook inválido" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });

  const token = (req.headers.get(HEADER_TOKEN_WEBHOOK) ?? new URL(req.url).searchParams.get("token") ?? "").trim();
  if (!instanceName || !token || !/^[0-9a-f]{32,128}$/i.test(token)) return naoAutorizado();

  const { data: instance } = await admin
    .from("evolution_configs")
    .select("id, org_id, server_url, api_key, instance_name, status, webhook_token, is_active")
    .eq("webhook_token", token)
    .maybeSingle();
  if (!instance || !iguais(String(instance.instance_name), instanceName)) {
    console.error(`[evolution] token do webhook desconhecido ou de outra instância (${instanceName})`);
    return naoAutorizado();
  }
  // Instância desligada em Configurações: nada entra por ela.
  if (instance.is_active === false) return ok({ ignored: "instância desligada" });

  // Conta de canal desta instância: a conversa nasce ligada a ela e tudo que
  // sair da conversa volta por este número (ver _shared/canal.ts).
  const contaDaInstancia = async () => {
    const { data: conta } = await admin.from("channel_accounts").select("id").eq("evolution_config_id", instance.id).maybeSingle();
    return (conta?.id as string | undefined) ?? null;
  };

  const normalizedEvent = event.toUpperCase().replace(/\./g, "_");

  // Conexão / QR: atualiza a instância (o wizard faz poll disso).
  if (normalizedEvent === "CONNECTION_UPDATE") {
    const state = data.state ?? data.connection;
    const telefone = data.wuid ? String(data.wuid).split("@")[0] : undefined;

    // Só `open` e `close` são desfechos. A Evolution emite `connecting` várias
    // vezes durante o handshake e também depois, em reconexões de socket — e um
    // desses, chegando atrasado, rebaixava uma instância que já estava
    // atendendo. O wizard voltava a exibir o QR de um número já pareado.
    if (state !== "open" && state !== "close") {
      // O número costuma vir junto do handshake: aproveita sem mexer no estado.
      if (telefone) {
        await admin
          .from("evolution_configs")
          .update({ phone_number: telefone, updated_at: new Date().toISOString() })
          .eq("id", instance.id);
      }
      return ok({ ignored: `estado intermediário: ${state ?? "desconhecido"}` });
    }

    const conectou = state === "open";
    await admin
      .from("evolution_configs")
      .update({
        status: conectou ? "connected" : "disconnected",
        phone_number: telefone,
        connected_at: conectou ? new Date().toISOString() : null,
        // QR de instância pareada não vale nada e ainda por cima reaparece na
        // tela se alguém reabrir o wizard.
        qr_code: conectou ? null : undefined,
        updated_at: new Date().toISOString(),
      })
      .eq("id", instance.id);
    // Número que estava atendendo caiu: a equipe fica sabendo. Fechar no meio do
    // pareamento não é queda, e voltar a conectar limpa o registro sozinho.
    if (!conectou && instance.status === "connected") {
      const conta = await contaDaInstancia();
      if (conta) await gravarEstado(admin, conta, quedaDaEvolution(data.statusReason));
    }
    return ok();
  }

  if (normalizedEvent === "QRCODE_UPDATED") {
    // A v2.3 manda o QR ora aninhado (`data.qrcode.base64`), ora plano
    // (`data.base64`) — o `/instance/connect` do mesmo servidor responde plano.
    // Ler só a forma aninhada gravava null e apagava o código que estava na
    // tela do usuário no meio do pareamento.
    // Só `base64` é imagem; `code` é a string crua do pareamento e não renderiza.
    const novoQr = qrDaResposta(data.qrcode) ?? qrDaResposta(data);

    // Evento sem QR nenhum não é motivo para apagar o que já está salvo: o
    // usuário pode estar com um código válido aberto neste exato momento.
    if (!novoQr) return ok({ ignored: "qrcode.updated sem código" });

    // Instância já pareada não volta a pedir QR. Este update gravava
    // `status: "connecting"` incondicionalmente, então um qrcode.updated
    // atrasado derrubava para "conectando" um número que estava conectado — foi
    // o que deixou o wizard preso na tela do QR com o WhatsApp já pareado.
    if (instance.status === "connected") {
      return ok({ ignored: "instância já conectada" });
    }

    await admin
      .from("evolution_configs")
      .update({ qr_code: novoQr, status: "connecting", updated_at: new Date().toISOString() })
      .eq("id", instance.id);
    return ok();
  }

  if (normalizedEvent !== "MESSAGES_UPSERT") return ok();

  const key = data.key ?? {};
  const { telefone, semTelefone } = enderecoDaMensagem(key, data);
  if (semTelefone) {
    // Sem o telefone não há como responder nem saber quem é.
    console.error(`[evolution] mensagem ${key.id ?? "?"} veio só com o identificador interno do WhatsApp (@lid). Atualize o servidor Evolution para 2.3 ou mais nova.`);
    return ok({ ignored: "mensagem sem telefone" });
  }
  if (!telefone) return ok({ ignored: "não é conversa individual" });
  const lida = lerMensagemEvolution(data.message);
  if (!lida) return ok({ ignored: "não é mensagem de conversa" });

  const credenciais = instance as unknown as { server_url: string; api_key: string; instance_name: string };
  const comum = {
    orgId: instance.org_id as string,
    provider: "evolution" as const,
    canal: "whatsapp",
    contaId: await contaDaInstancia(),
    lida,
    baixar: () => baixarMidiaEvolution(credenciais.server_url, credenciais.api_key, credenciais.instance_name, data),
  };
  const enviadaEm = dataEmSegundos(data.messageTimestamp);

  // Mensagem que saiu deste número. A Evolution avisa também das que o CRM enviou.
  if (key.fromMe) {
    const id = String(key.id ?? "");
    await depoisDaResposta(registrarEnviadaPorFora(admin, {
      ...comum, destinatario: telefone, ids: id ? [id] : [], origem: origemDaEnviada(id, data.source), dePessoa: true,
      quando: horaDaMensagem(enviadaEm, chegouEm),
    }));
    return ok();
  }

  const recebida: Recebida = {
    ...comum, remetente: telefone, nome: data.pushName || null, id: key.id ?? null, anuncio: anuncioDaEvolution(data), enviadaEm, chegouEm,
  };
  let gravada;
  try {
    gravada = await gravarRecebida(admin, recebida);
  } catch (e) {
    // Erro, em vez de 200 com a mensagem perdida: a Evolution entrega de novo.
    console.error(`[evolution] mensagem ${key.id ?? "?"}: ${e instanceof Error ? e.message : e}`);
    return new Response(JSON.stringify({ error: "falha ao gravar a mensagem" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
  if (!gravada) return ok({ ignored: "duplicada" });
  await depoisDaResposta(Promise.all([
    completarRecebida(admin, recebida, gravada),
    gravada.contatoId && sincronizarFoto(admin, credenciais, gravada.contatoId, telefone),
  ]));
  return ok();
});
