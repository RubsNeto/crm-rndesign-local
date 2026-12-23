// Contato e conversa de quem mandou mensagem, à prova de rajada.
//
// POR QUE ISSO EXISTE: no WhatsApp o primeiro contato costuma chegar em várias
// mensagens seguidas, e cada uma vira uma invocação paralela do webhook. Todas
// fazem SELECT, não acham nada e tentam INSERT. Os índices únicos
// (uniq_contact_whatsapp_por_org e conversations_unique_channel_contact) barram
// as cópias, mas o erro era ignorado: a invocação ficava sem conversa e saía
// sem gravar a mensagem. O hard smoke de 14/09 mandou 6 mensagens simultâneas e
// só 1 ficou no CRM. Aqui quem perde a corrida adota a linha de quem ganhou.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { variantesDoTelefone } from "./telefone.ts";

const VIOLACAO_UNICA = "23505";

interface LinhaDaConversa {
  id: string;
  status: string;
  phone_number: string;
  contact_id: string | null;
  channel_contact_id: string | null;
  provider_conversation_id: string | null;
}

export interface ConversaResolvida extends LinhaDaConversa {
  /** true só para a invocação que de fato criou a conversa. */
  criada: boolean;
}

const COLUNAS = "id, status, phone_number, contact_id, channel_contact_id, provider_conversation_id";

export interface FiltroDaConversa {
  org_id: string;
  phone_number: string;
  channel?: string;
  channel_account_id?: string | null;
  provider?: string;
  /** Id da pessoa no canal, quando o provedor informa. */
  channel_contact_id?: string | null;
}

/**
 * Procura a conversa do telefone. No WhatsApp o mesmo número pode estar gravado
 * com ou sem o nono dígito (a conta antiga não tem): vale o igual e, sem ele, o
 * outro jeito de escrever. Quem passa a usar nome de usuário deixa de mostrar o
 * telefone, mas o id da pessoa no canal continua o mesmo.
 */
async function buscarConversa(
  admin: SupabaseClient, filtro: FiltroDaConversa, conta: string | null | "qualquer",
): Promise<LinhaDaConversa | null> {
  const noWhatsapp = (filtro.channel ?? "whatsapp") === "whatsapp";
  const procurar = async (coluna: "phone_number" | "channel_contact_id", valores: string[]) => {
    let q = admin.from("conversations").select(COLUNAS).eq("org_id", filtro.org_id).in(coluna, valores)
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(10);
    if (filtro.channel) q = q.eq("channel", filtro.channel);
    // Órfã só é adotada se for do mesmo provedor da conta que a reclama.
    if (conta === null) {
      q = q.is("channel_account_id", null);
      if (filtro.provider) q = q.eq("provider", filtro.provider);
    } else if (conta !== "qualquer") q = q.eq("channel_account_id", conta);
    const { data, error } = await q;
    if (error) console.error(`[conversa] falha ao procurar a conversa: ${error.message}`);
    return (data ?? []) as LinhaDaConversa[];
  };

  const pelosNumeros = await procurar("phone_number", noWhatsapp ? variantesDoTelefone(filtro.phone_number) : [filtro.phone_number]);
  const achada = pelosNumeros.find((c) => c.phone_number === filtro.phone_number) ?? pelosNumeros[0];
  if (achada || !noWhatsapp || !filtro.channel_contact_id) return achada ?? null;
  return (await procurar("channel_contact_id", [filtro.channel_contact_id]))[0] ?? null;
}

/** A conversa do telefone nesta conta ou, sem ela, a antiga que ainda não tem conta. Não cria nem adota. */
export async function acharConversa(admin: SupabaseClient, filtro: FiltroDaConversa): Promise<{ id: string; status: string } | null> {
  const conta = filtro.channel_account_id ?? null;
  return (conta && await buscarConversa(admin, filtro, conta)) || await buscarConversa(admin, filtro, null);
}

/**
 * Busca a conversa por org + telefone (+ canal e conta, quando informados) e
 * cria com o resultado de `novaConversa` se não existir. A fábrica só roda
 * quando vai criar: ela costuma sortear o atendente (pick_agent_for_channel), e
 * sortear para uma conversa que já existe avançaria o rodízio à toa. Devolve
 * null só em erro real, já logado.
 *
 * Com `channel_account_id`, a conversa é da CONTA (um número = uma conversa com
 * o lead). Conversa antiga do mesmo telefone sem conta, e do mesmo provedor, é
 * adotada por esta: o histórico anterior a 16/10/2026 não se divide em duas
 * conversas, e uma conversa do Zernio nunca vira conversa de uma instância
 * Evolution.
 */
export async function obterOuCriarConversa(
  admin: SupabaseClient,
  filtro: FiltroDaConversa,
  novaConversa: () => Promise<Record<string, unknown>>,
): Promise<ConversaResolvida | null> {
  const conta = filtro.channel_account_id ?? null;
  // Sem conta informada (quem chama ainda não sabe por onde a conversa entrou),
  // qualquer conversa do telefone serve, como antes.
  const existente = await buscarConversa(admin, filtro, conta ?? "qualquer");
  if (existente) return { ...existente, criada: false };

  if (conta) {
    const orfa = await buscarConversa(admin, filtro, null);
    if (orfa) {
      const { data: adotada } = await admin
        .from("conversations")
        .update({ channel_account_id: conta })
        .eq("id", orfa.id)
        .is("channel_account_id", null)
        .select("id")
        .maybeSingle();
      // Outra invocação pode ter adotado a mesma conversa para OUTRA conta no
      // meio do caminho; nesse caso ela já não é órfã e seguimos para criar.
      if (adotada) return { ...orfa, criada: false };
    }
  }

  const { data: criada, error } = await admin
    .from("conversations")
    .insert({
      ...(await novaConversa()),
      org_id: filtro.org_id,
      phone_number: filtro.phone_number,
      ...(conta ? { channel_account_id: conta } : {}),
    })
    .select(COLUNAS)
    .single();
  if (criada) return { ...criada as LinhaDaConversa, criada: true };

  if (error?.code === VIOLACAO_UNICA) {
    const vencedora = await buscarConversa(admin, filtro, conta ?? "qualquer");
    if (vencedora) return { ...vencedora, criada: false };
  }
  console.error(`[conversa] não foi possível criar a conversa de ${filtro.phone_number}: ${error?.message ?? "sem retorno"}`);
  return null;
}

/** Quem atende a conversa que começa agora: a IA, se estiver ligada na empresa e no número, ou a equipe. */
export async function quemAtende(admin: SupabaseClient, orgId: string, contaId: string | null): Promise<"ai_active" | "human_takeover"> {
  const { data, error } = await admin.rpc("ia_atende", { p_org: orgId, p_conta: contaId });
  if (error) console.error(`[conversa] não deu para saber se a IA atende: ${error.message}`);
  return data === false ? "human_takeover" : "ai_active";
}

/**
 * A mesma mensagem já foi gravada? Os provedores reentregam o webhook quando
 * não recebem 200 a tempo (a Meta por até 36 h, com várias mensagens no mesmo
 * corpo), e o id da mensagem é o mesmo em cada tentativa. Sem esta pergunta
 * a reentrega virava mensagem repetida no inbox e resposta repetida da IA.
 * Sem id (payload sem `id`), não dá para saber: segue como nova.
 */
export async function mensagemJaRegistrada(
  admin: SupabaseClient,
  orgId: string,
  providerMessageId: string | null | undefined,
): Promise<boolean> {
  if (!providerMessageId) return false;
  const { data, error } = await admin
    .from("conversation_messages")
    .select("id")
    .eq("org_id", orgId)
    .eq("provider_message_id", providerMessageId)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error(`[conversa] não deu para conferir a mensagem ${providerMessageId}: ${error.message}`);
    return false;
  }
  return !!data;
}

/**
 * De quem é este telefone, em qualquer formato: com ou sem máscara, 55 e nono
 * dígito, no campo do WhatsApp ou no do telefone. Quem se cadastrou pelo
 * formulário e depois chama no WhatsApp é a mesma pessoa. `adotar` preenche o
 * WhatsApp do contato que só tinha o telefone. A regra está no banco
 * (achar_contato_pelo_telefone).
 */
export async function acharContatoPeloTelefone(
  admin: SupabaseClient, orgId: string, telefone: string, { adotar = false } = {},
): Promise<{ id: string; avatar_synced_at: string | null } | null> {
  const { data, error } = await admin
    .rpc("achar_contato_pelo_telefone", { p_org: orgId, p_telefone: telefone, p_adotar: adotar }).maybeSingle();
  if (error) console.error(`[conversa] falha ao procurar o contato pelo telefone: ${error.message}`);
  return (data as { id: string; avatar_synced_at: string | null } | null) ?? null;
}

/** Contato de quem mandou mensagem no WhatsApp, criado com `novoContato` se não existir. */
export async function obterOuCriarContatoWhatsapp(
  admin: SupabaseClient,
  orgId: string,
  telefone: string,
  novoContato: Record<string, unknown>,
): Promise<{ id: string; avatar_synced_at: string | null } | null> {
  const buscar = () => acharContatoPeloTelefone(admin, orgId, telefone, { adotar: true });
  const existente = await buscar();
  if (existente) return existente;

  const { data: criado, error } = await admin
    .from("contacts")
    .insert({ ...novoContato, org_id: orgId, whatsapp_phone: telefone })
    .select("id, avatar_synced_at")
    .single();
  if (criado) return criado;

  if (error?.code === VIOLACAO_UNICA) {
    const vencedor = await buscar();
    if (vencedor) return vencedor;
  }
  console.error(`[conversa] não foi possível criar o contato ${telefone}: ${error?.message ?? "sem retorno"}`);
  return null;
}

/**
 * Contato de canal sem telefone (Instagram, Messenger, Telegram...) por org +
 * `custom_fields.channel` + `custom_fields.channel_contact_id`, com o índice
 * uniq_contact_canal_por_org garantindo um só contato na rajada. `novo` é true
 * só para a invocação que de fato criou.
 */
export async function obterOuCriarContatoCanal(
  admin: SupabaseClient,
  orgId: string,
  canal: string,
  idNoCanal: string,
  novoContato: Record<string, unknown>,
): Promise<{ id: string; novo: boolean } | null> {
  const buscar = async () => {
    const { data } = await admin
      .from("contacts")
      .select("id")
      .eq("org_id", orgId)
      .eq("custom_fields->>channel", canal)
      .eq("custom_fields->>channel_contact_id", idNoCanal)
      .is("merged_into_id", null)
      .maybeSingle();
    return data;
  };

  const existente = await buscar();
  if (existente) return { id: existente.id, novo: false };

  const campos = (novoContato.custom_fields ?? {}) as Record<string, unknown>;
  const { data: criado, error } = await admin
    .from("contacts")
    .insert({
      ...novoContato,
      org_id: orgId,
      custom_fields: { ...campos, channel: canal, channel_contact_id: idNoCanal },
    })
    .select("id")
    .single();
  if (criado) return { id: criado.id, novo: true };

  if (error?.code === VIOLACAO_UNICA) {
    const vencedor = await buscar();
    if (vencedor) return { id: vencedor.id, novo: false };
  }
  console.error(`[conversa] não foi possível criar o contato ${canal}:${idNoCanal}: ${error?.message ?? "sem retorno"}`);
  return null;
}
