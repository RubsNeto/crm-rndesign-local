// Põe na conversa o que a equipe respondeu por fora do CRM: no aplicativo do
// WhatsApp, no WhatsApp Web ou no painel do provedor. Sem isto a conversa
// parecia sem resposta e a IA falava por cima da pessoa.
//
// O provedor avisa de toda mensagem enviada pelo número, inclusive as do CRM.
// Quem separa uma da outra é o banco (registrar_enviada_por_fora), pelo id.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { acharContatoPeloTelefone, acharConversa, obterOuCriarConversa } from "./conversa.ts";
import { completarArquivo, type Baixar } from "./midiaDaConversa.ts";
import type { MensagemLida } from "./mensagemDaConversa.ts";

export interface EnviadaPorFora {
  orgId: string;
  provider: "evolution" | "meta_official" | "zernio";
  canal: string;
  /** Conta de canal por onde saiu; null quando o CRM ainda não tem a conta. */
  contaId: string | null;
  /** Telefone de quem recebeu ou, fora do WhatsApp, o id da pessoa no canal. */
  destinatario: string | null;
  /** Id da pessoa no canal, quando o provedor informa. */
  idNoCanal?: string | null;
  /** Id da conversa no provedor, quando ele informa (Zernio). */
  conversaNoProvedor?: string | null;
  /** Ids da mensagem no provedor. O primeiro é o que fica gravado. */
  ids: string[];
  lida: MensagemLida;
  /** celular: saiu do aplicativo, com certeza. fora: pode ser o eco de um envio do CRM. */
  origem: "celular" | "fora";
  /** Falso para automação do provedor: entra na conversa e a IA continua nela. */
  dePessoa: boolean;
  /** Hora da mensagem (ver horaDaMensagem). */
  quando: Date;
  baixar: Baixar;
}

/** O CRM grava o envio logo depois da resposta do provedor, e o aviso pode chegar antes. */
const ESPERA_DO_CRM_MS = 8000;
/** A saudação automática sai junto com a mensagem do cliente: dá tempo de ela ser gravada primeiro. */
const ESPERA_DO_CLIENTE_MS = 4000;
/** Ao conectar um número o provedor pode entregar o histórico antigo do aplicativo. */
const IDADE_MAXIMA_MS = 24 * 60 * 60 * 1000;

const esperarDeVerdade = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));

async function conversaDaEnviada(admin: SupabaseClient, e: EnviadaPorFora): Promise<{ id: string; status: string } | null> {
  if (e.conversaNoProvedor) {
    const { data, error } = await admin.from("conversations").select("id, status")
      .eq("org_id", e.orgId).eq("provider", e.provider).eq("provider_conversation_id", e.conversaNoProvedor)
      .limit(1).maybeSingle();
    if (error) throw new Error(`conversa não lida: ${error.message}`);
    if (data) return data;
  }
  if (!e.destinatario) return null;

  const filtro = {
    org_id: e.orgId, phone_number: e.destinatario, channel: e.canal, channel_account_id: e.contaId, provider: e.provider,
    channel_contact_id: e.idNoCanal,
  };
  const existente = await acharConversa(admin, filtro);
  if (existente) return existente;

  // A equipe chamou pelo celular alguém que já é contato: a conversa começa aqui,
  // com a pessoa. Quem não é contato (a família, um fornecedor) não entra no CRM.
  if (e.canal !== "whatsapp" || e.origem !== "celular") return null;
  const contato = await acharContatoPeloTelefone(admin, e.orgId, e.destinatario, { adotar: true });
  if (!contato) return null;
  return await obterOuCriarConversa(admin, filtro, () =>
    Promise.resolve({ contact_id: contato.id, channel: e.canal, provider: e.provider, status: "human_takeover", unread_count: 0 }));
}

/** Devolve o que foi feito, em texto, para o log. Lança se o banco falhar. */
export async function registrarEnviadaPorFora(
  admin: SupabaseClient, enviada: EnviadaPorFora, esperar: (ms: number) => Promise<unknown> = esperarDeVerdade,
): Promise<string> {
  const { ids, lida } = enviada;
  if (ids.length === 0) return "sem id do provedor";
  if (Date.now() - enviada.quando.getTime() > IDADE_MAXIMA_MS) return "histórico antigo";

  const conversa = await conversaDaEnviada(admin, enviada);
  if (!conversa) return "sem conversa no CRM";

  if (enviada.origem === "fora") await esperar(ESPERA_DO_CRM_MS);
  else if (conversa.status === "ai_active") await esperar(ESPERA_DO_CLIENTE_MS);

  const { data, error } = await admin.rpc("registrar_enviada_por_fora", {
    p_conversa: conversa.id, p_ids: ids, p_tipo: lida.tipo, p_texto: lida.texto, p_previa: lida.previa,
    p_origem: enviada.origem, p_quando: enviada.quando.toISOString(), p_de_pessoa: enviada.dePessoa,
  });
  if (error) throw new Error(`enviada por fora não gravada: ${error.message}`);

  const { acao, mensagem_id } = data as { acao: string; mensagem_id?: string };
  if (acao === "gravada" && mensagem_id && lida.arquivo) {
    await completarArquivo(
      admin, { id: mensagem_id, orgId: enviada.orgId, conversaId: conversa.id, idNoProvedor: ids[0] }, lida.arquivo, enviada.baixar,
    );
  }
  return acao;
}
