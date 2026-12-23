// Põe no CRM a mensagem que o cliente mandou, igual para os três provedores:
// contato, conversa, negócio e a mensagem. O que demora (arquivo, transcrição,
// pontuação e IA) fica para depois da resposta ao provedor.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { nomeDoCanal, type Provedor } from "./canal.ts";
import {
  type ConversaResolvida, mensagemJaRegistrada, obterOuCriarContatoCanal, obterOuCriarContatoWhatsapp, obterOuCriarConversa, quemAtende,
} from "./conversa.ts";
import { horaDaMensagem, type MensagemLida } from "./mensagemDaConversa.ts";
import { completarArquivo, type Baixar } from "./midiaDaConversa.ts";
import { garantirNegocioAberto } from "./negocio.ts";
import { type Anuncio, comOrigem, origemDoAnuncio, registrarOrigem } from "./origemDoLead.ts";
import { responderComIA } from "./respostaDaIA.ts";
import { semTelefone, telefoneNoCanal } from "./telefone.ts";

export interface Recebida {
  orgId: string;
  provider: Provedor;
  canal: string;
  /** Conta de canal por onde entrou; null quando o CRM ainda não tem a conta. */
  contaId: string | null;
  /** Telefone de quem mandou ou, quando não há telefone, o id da pessoa no canal. */
  remetente: string;
  /** Id da pessoa no canal, quando o provedor manda separado do telefone. */
  idNoCanal?: string | null;
  nome: string | null;
  /** Id da conversa no provedor, quando ele informa (Zernio). */
  conversaNoProvedor?: string | null;
  /** Id da mensagem no provedor: é por ele que a reentrega é reconhecida. */
  id: string | null;
  lida: MensagemLida;
  /** O anúncio em que a pessoa tocou antes de escrever. */
  anuncio?: Anuncio | null;
  enviadaEm: Date | null;
  chegouEm: Date;
  baixar: Baixar;
}

export interface RecebidaGravada {
  mensagemId: string;
  conversaId: string;
  contatoId: string | null;
  conversaNova: boolean;
  /** Situação da conversa depois da mensagem. */
  status: string;
}

type Remetente = Pick<Recebida, "orgId" | "canal" | "remetente" | "idNoCanal" | "nome" | "anuncio">;

/** Nome da pessoa ou, sem ele, o telefone (nas mensagens ele não passa por nome: nomeDaPessoa.ts). */
const comoChamar = (r: Remetente) => r.nome || telefoneNoCanal(r.canal, r.remetente) || "Sem nome";

const origemDe = (r: Remetente) => (r.anuncio ? origemDoAnuncio(r.anuncio, r.canal) : null);

/** Contato de quem mandou, criado como lead se não existir. */
export async function contatoDoRemetente(admin: SupabaseClient, r: Remetente): Promise<{ id: string } | null> {
  const idNoCanal = r.idNoCanal ?? r.remetente;
  const lead = comOrigem({ first_name: comoChamar(r), status: "lead", source: r.canal }, origemDe(r));
  if (r.canal === "whatsapp" && !semTelefone(r.remetente)) {
    const canal = r.idNoCanal ? { channel: r.canal, channel_contact_id: idNoCanal } : {};
    const campos = { ...(lead.custom_fields as Record<string, unknown> | undefined), ...canal };
    return await obterOuCriarContatoWhatsapp(admin, r.orgId, r.remetente, {
      ...lead, ...(Object.keys(campos).length ? { custom_fields: campos } : {}),
    });
  }
  if (r.canal === "whatsapp") {
    // Sem o telefone, a pessoa é reconhecida pela conversa que já teve em outro
    // número da empresa.
    const { data } = await admin.from("conversations").select("contact_id")
      .eq("org_id", r.orgId).eq("channel", "whatsapp").eq("channel_contact_id", idNoCanal)
      .not("contact_id", "is", null).limit(1).maybeSingle();
    if (data?.contact_id) return { id: data.contact_id as string };
  }
  return await obterOuCriarContatoCanal(admin, r.orgId, r.canal, idNoCanal, lead);
}

/** Conversa que ainda não existia: com o contato, quem atende e a IA, se ela estiver ligada neste canal. */
export async function novaConversaDe(
  admin: SupabaseClient, r: Remetente & Pick<Recebida, "provider" | "contaId" | "conversaNoProvedor">,
): Promise<Record<string, unknown>> {
  const contato = await contatoDoRemetente(admin, r);
  const [{ data: atendente }, status] = await Promise.all([
    admin.rpc("pick_agent_for_channel", { p_org: r.orgId, p_channel: r.canal }),
    quemAtende(admin, r.orgId, r.contaId),
  ]);
  return {
    channel: r.canal,
    provider: r.provider,
    channel_contact_id: r.idNoCanal ?? null,
    channel_contact_name: r.idNoCanal ? r.nome : null,
    provider_conversation_id: r.conversaNoProvedor ?? null,
    contact_id: contato?.id ?? null,
    assigned_to: atendente ?? null,
    status,
    unread_count: 0,
  };
}

/** O que a conversa que já existia ganha com esta mensagem. */
async function atualizarConversa(admin: SupabaseClient, r: Recebida, conversa: ConversaResolvida, contatoId: string | null) {
  const mostrouOTelefone = semTelefone(conversa.phone_number) && !semTelefone(r.remetente);
  const ajustes: Record<string, unknown> = {
    ...(contatoId !== conversa.contact_id ? { contact_id: contatoId } : {}),
    // A conversa aberta por um modelo nasce sem o id do provedor, e reconectar a
    // conta pode trocar o que havia: sem o id certo, a resposta não sai.
    ...(r.conversaNoProvedor && r.conversaNoProvedor !== conversa.provider_conversation_id
      ? { provider_conversation_id: r.conversaNoProvedor } : {}),
    ...(r.idNoCanal && r.idNoCanal !== conversa.channel_contact_id ? { channel_contact_id: r.idNoCanal } : {}),
    ...(mostrouOTelefone ? { phone_number: r.remetente } : {}),
  };
  if (Object.keys(ajustes).length === 0) return;
  const { error } = await admin.from("conversations").update(ajustes).eq("id", conversa.id);
  if (error) console.error(`[recebida] conversa não atualizada: ${error.message}`);
  if (mostrouOTelefone && contatoId) {
    await admin.from("contacts").update({ whatsapp_phone: r.remetente }).eq("id", contatoId).is("whatsapp_phone", null);
  }
}

/**
 * Grava a mensagem. null quando ela já estava no CRM (o provedor entrega de novo
 * se a resposta demora). Lança se o banco falhar: respondendo erro, o provedor
 * manda outra vez e a mensagem não se perde.
 */
export async function gravarRecebida(admin: SupabaseClient, r: Recebida): Promise<RecebidaGravada | null> {
  if (await mensagemJaRegistrada(admin, r.orgId, r.id)) return null;
  const quando = horaDaMensagem(r.enviadaEm, r.chegouEm).toISOString();

  const conversa = await obterOuCriarConversa(
    admin,
    {
      org_id: r.orgId, phone_number: r.remetente, channel: r.canal, channel_account_id: r.contaId, provider: r.provider,
      channel_contact_id: r.idNoCanal,
    },
    async () => ({ ...await novaConversaDe(admin, r), last_message_at: quando, last_message_preview: r.lida.previa, unread_count: 1 }),
  );
  if (!conversa) throw new Error("a conversa não foi registrada");

  let contatoId = conversa.contact_id;
  if (!conversa.criada) {
    contatoId ??= (await contatoDoRemetente(admin, r))?.id ?? null;
    await atualizarConversa(admin, r, conversa, contatoId);
  }
  // Antes do negócio, que nasce com a origem do contato. Quem já estava no CRM e agora chegou por
  // um anúncio também ganha a campanha, se ainda não tinha nenhuma.
  const origem = origemDe(r);
  if (origem && contatoId) await registrarOrigem(admin, r.orgId, contatoId, origem);
  if (conversa.criada) {
    // Lead novo entra no funil. O negócio vem antes da mensagem: a regra de mudar
    // de etapa quando o cliente responde precisa dele.
    const negocio = await garantirNegocioAberto(admin, r.orgId, contatoId, `Atendimento ${nomeDoCanal(r.canal)}: ${comoChamar(r)}`);
    if (negocio) await admin.from("conversations").update({ deal_id: negocio }).eq("id", conversa.id);
  }

  const { data, error } = await admin.rpc("registrar_recebida", {
    p_conversa: conversa.id, p_id: r.id, p_tipo: r.lida.tipo, p_texto: r.lida.texto, p_previa: r.lida.previa,
    p_quando: quando, p_nova: conversa.criada, p_anuncio: r.anuncio ?? null,
  });
  if (error) throw new Error(`a mensagem não foi gravada: ${error.message}`);
  const { acao, mensagem_id, status } = data as { acao: string; mensagem_id?: string; status?: string };
  if (acao === "repetida") return null;
  if (acao !== "gravada" || !mensagem_id) throw new Error(`a mensagem não foi gravada: ${acao}`);
  return { mensagemId: mensagem_id, conversaId: conversa.id, contatoId, conversaNova: conversa.criada, status: status ?? conversa.status };
}

async function pontuar(admin: SupabaseClient, r: Recebida, g: RecebidaGravada): Promise<void> {
  if (!g.contatoId) return;
  const quem = { p_org: r.orgId, p_contact: g.contatoId, p_channel: r.canal };
  // Uma depois da outra: as duas somam no mesmo contato. Sem regra ligada, o banco não faz nada.
  // O evento vai escrito por extenso: a tela de pontuação confere a lista dela com o código.
  const feitas = [
    ...(g.conversaNova ? [await admin.rpc("apply_lead_score", { ...quem, p_event: "conversation_started" })] : []),
    await admin.rpc("apply_lead_score", { ...quem, p_event: "message_received" }),
  ];
  for (const { error } of feitas) if (error) console.error(`[recebida] pontuação não aplicada: ${error.message}`);
}

/** O que pode esperar a resposta ao provedor. Uma parte que falha não impede as outras. */
export async function completarRecebida(admin: SupabaseClient, r: Recebida, g: RecebidaGravada): Promise<void> {
  const arquivo = r.lida.arquivo && completarArquivo(
    admin, { id: g.mensagemId, orgId: r.orgId, conversaId: g.conversaId, idNoProvedor: r.id }, r.lida.arquivo, r.baixar,
  );
  for (const parte of await Promise.allSettled([arquivo, pontuar(admin, r, g)])) {
    if (parte.status === "rejected") console.error("[recebida]", parte.reason instanceof Error ? parte.reason.message : parte.reason);
  }
  if (g.status === "ai_active") await responderComIA(admin, g.conversaId, g.mensagemId, r.chegouEm);
}
