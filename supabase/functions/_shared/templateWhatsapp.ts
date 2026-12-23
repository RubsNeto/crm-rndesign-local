// Templates do WhatsApp oficial (Meta e Zernio): leitura, validação e envio.
//
// Usado por message-templates (listar/criar), ai-outreach (abordagem ativa) e
// send-template-message (atendente retomando conversa fora da janela de 24h).
//
// PADRAO_VARIAVEL e renderTemplate existem também em src/lib/templateWhatsapp.ts
// (a tela monta a prévia). O teste do front compara os dois padrões.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { contaConectadaNoZernio, contasDaOrg, GRAPH_API, ZERNIO_API, type ContaCanal } from "./canal.ts";
import { mandarPelaMeta, mandarPeloZernio, type EnvioQueAbreConversa } from "./envio.ts";
import { no } from "./mensagemDaConversa.ts";
import { CANAL_DESLIGADO, motivoDaMeta, motivoSemResposta } from "./motivoDaFalha.ts";
import type { Valores } from "./textoComVariaveis.ts";
import { type VariavelDoModelo, valoresDasVariaveis } from "./variaveisDoModelo.ts";

const PADRAO_VARIAVEL = /\{\{\s*(\d+)\s*\}\}/g;

/** Limite da Meta para o corpo de um template já com as variáveis. */
const MAX_VARIAVEL = 1024;
const TEMPO_DA_LISTA_MS = 15_000;
/** Código da Meta para o acesso que venceu ou foi retirado. */
const ACESSO_VENCIDO = 190;
const SEM_WHATSAPP_NO_ZERNIO = "Nenhum WhatsApp está conectado no Zernio. Veja em Configurações > Canais.";

export type ProvedorOficial = "meta_official" | "zernio";

export interface TemplateNormalizado {
  id: string | null;
  name: string;
  status: string;
  category: string;
  language: string;
  body_text: string;
  /** Quantas variáveis o corpo espera: o envio precisa entregar exatamente isso. */
  param_count: number;
}

/** Extrai o texto do componente BODY, aceitando o type em maiúsculas ou minúsculas. */
function corpoDe(components: unknown): string {
  const lista = Array.isArray(components) ? components : [];
  const body = lista.find(
    (c) => String((c as { type?: string })?.type ?? "").toLowerCase() === "body",
  ) as { text?: string } | undefined;
  return body?.text ?? "";
}

/** Conta placeholders posicionais distintos ({{1}}, {{2}}, ...) no corpo. */
export function contarParametros(texto: string): number {
  return new Set([...texto.matchAll(PADRAO_VARIAVEL)].map((m) => Number(m[1]))).size;
}

export function normalizarTemplate(raw: Record<string, unknown>): TemplateNormalizado {
  const corpo = corpoDe(raw.components);
  return {
    id: (raw.id as string) ?? null,
    name: String(raw.name ?? ""),
    status: String(raw.status ?? "UNKNOWN").toUpperCase(),
    category: String(raw.category ?? "").toUpperCase(),
    language: String(raw.language ?? ""),
    body_text: corpo,
    param_count: contarParametros(corpo),
  };
}

/** Texto final do template com os valores no lugar das variáveis. */
export function renderTemplate(corpo: string, parametros: string[]): string {
  return corpo.replace(PADRAO_VARIAVEL, (_m, numero: string) => parametros[Number(numero) - 1] ?? "");
}

export const quantasVariaveis = (n: number) => (n === 1 ? "1 variável" : `${n} variáveis`);

/** Motivo da recusa em linguagem de quem atende, ou null quando pode enviar. */
export function validarParametros(template: TemplateNormalizado, parametros: string[]): string | null {
  if (template.status !== "APPROVED") return "Este modelo ainda não foi aprovado pelo WhatsApp.";
  if (parametros.length !== template.param_count) {
    return `O modelo pede ${quantasVariaveis(template.param_count)}, mas recebeu ${parametros.length}.`;
  }
  if (parametros.some((p) => !p.trim())) return "Preencha todas as variáveis do modelo.";
  if (parametros.some((p) => /[\r\n\t]/.test(p))) return "As variáveis não podem ter quebra de linha.";
  if (parametros.some((p) => p.length > MAX_VARIAVEL)) return "Variável longa demais para o WhatsApp.";
  return null;
}

export interface CanalOficial {
  provider: string;
  meta?: { phone_number_id: string; access_token: string };
  /** account_id preenchido = conta de canal conhecida; sem ele, resolve pela plataforma. */
  zernio?: { api_key: string; profile_id: string; account_id?: string | null };
}

/** Credenciais oficiais de uma conta de canal, no formato que o envio de template usa. */
export function canalOficialDaConta(conta: ContaCanal): CanalOficial {
  return {
    provider: conta.provider,
    meta: conta.meta ?? undefined,
    zernio: conta.zernio ?? undefined,
  };
}

export interface AcessoAosTemplates {
  canal: CanalOficial;
  listUrl: string;
  createUrl: string;
  headers: Record<string, string>;
  extraCreateFields: Record<string, unknown>;
  /** A Meta espera os tipos de componente em maiúsculas; o Zernio, em minúsculas. */
  componentCase: "upper" | "lower";
}

/**
 * Credenciais e endereços de template do provedor oficial. Com `conta` (a conta
 * de canal da conversa), usa as credenciais dela; sem conta, a primeira conta
 * ativa do provedor na organização.
 */
export async function acessoAosTemplates(
  admin: SupabaseClient, orgId: string, provider: ProvedorOficial, conta: ContaCanal | null = null,
): Promise<AcessoAosTemplates | { erro: string }> {
  const escolhida = conta && conta.provider === provider
    ? conta
    : (await contasDaOrg(admin, orgId, { provider, channel: "whatsapp" }))[0] ?? null;

  if (provider === "meta_official") {
    const meta = escolhida?.meta;
    if (!meta) return { erro: "Nenhum número da API oficial da Meta está ligado. Veja em Configurações > Canais." };

    const base = `${GRAPH_API}/${meta.business_account_id}/message_templates`;
    return {
      canal: {
        provider,
        meta: { phone_number_id: meta.phone_number_id, access_token: meta.access_token },
      },
      listUrl: `${base}?limit=100`,
      createUrl: base,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${meta.access_token}` },
      extraCreateFields: {},
      componentCase: "upper",
    };
  }

  const zernio = escolhida?.zernio;
  if (!zernio) return { erro: "O Zernio não está conectado. Veja em Configurações > Canais." };

  const accountId = zernio.account_id ?? await contaConectadaNoZernio(zernio, "whatsapp");
  if (!accountId) return { erro: SEM_WHATSAPP_NO_ZERNIO };

  return {
    canal: {
      provider,
      zernio: { api_key: zernio.api_key, profile_id: zernio.profile_id, account_id: accountId },
    },
    listUrl: `${ZERNIO_API}/whatsapp/templates?accountId=${encodeURIComponent(accountId)}`,
    createUrl: `${ZERNIO_API}/whatsapp/templates`,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${zernio.api_key}` },
    extraCreateFields: { accountId },
    componentCase: "lower",
  };
}

/** Lê os modelos direto do provedor (não há cópia no banco). */
export async function listarTemplates(
  acesso: AcessoAosTemplates,
): Promise<{ templates: TemplateNormalizado[] } | { erro: string }> {
  let resp: Response;
  try {
    resp = await fetch(acesso.listUrl, { headers: acesso.headers, signal: AbortSignal.timeout(TEMPO_DA_LISTA_MS) });
  } catch (e) {
    console.error(`[modelos] sem resposta: ${e instanceof Error ? e.message : e}`);
    return { erro: motivoSemResposta(acesso.canal.provider === "zernio" ? "o Zernio" : "a Meta", false) };
  }
  const data = no(await resp.json().catch(() => null)) ?? {};
  if (!resp.ok) {
    const erro = no(data.error);
    console.error(`[modelos] recusado (${resp.status}): ${JSON.stringify(data).slice(0, 300)}`);
    if (Number(erro?.code) === ACESSO_VENCIDO) return { erro: motivoDaMeta(ACESSO_VENCIDO) };
    return { erro: `Não foi possível ler os modelos do WhatsApp: ${erro?.message ?? (typeof data.error === "string" ? data.error : `erro ${resp.status}`)}` };
  }
  // Meta devolve em `data`; Zernio, em `templates`.
  const raw = (data.templates ?? data.data ?? []) as Record<string, unknown>[];
  return { templates: raw.map(normalizarTemplate) };
}

export interface TemplateEscolhido {
  nome: string;
  idioma: string;
}

/** O modelo no formato da Meta. Sem variável não vai `components`: vazio ela recusa. */
export function modeloParaAMeta(template: TemplateEscolhido, params: string[]) {
  return {
    type: "template",
    template: {
      name: template.nome,
      language: { code: template.idioma },
      ...(params.length > 0
        ? { components: [{ type: "body", parameters: params.map((v) => ({ type: "text", text: v })) }] }
        : {}),
    },
  };
}

export function modeloParaOZernio(accountId: string, telefone: string, template: TemplateEscolhido, params: string[]) {
  return {
    accountId,
    participantId: telefone,
    templateName: template.nome,
    templateLanguage: template.idioma,
    ...(params.length > 0 ? { templateParams: params } : {}),
  };
}

export interface ModeloPronto {
  canal: CanalOficial;
  template: TemplateEscolhido;
  params: string[];
  /** O que o cliente vai ler: é o que fica gravado na conversa. */
  texto: string;
}

/** O modelo lido no provedor. Com os valores das variáveis, diz o que sai ou por que não pode sair. */
export type ModeloLido = (params: string[]) => ModeloPronto | { erro: string };

/** Lê o modelo no provedor, uma vez para todo mundo que vai receber. */
export async function prepararModelo(
  admin: SupabaseClient, conta: ContaCanal, escolhido: TemplateEscolhido,
): Promise<ModeloLido | { erro: string }> {
  const acesso = await acessoAosTemplates(admin, conta.org_id, conta.provider as ProvedorOficial, conta);
  if ("erro" in acesso) return acesso;
  const lista = await listarTemplates(acesso);
  if ("erro" in lista) return lista;
  const modelo = lista.templates.find((t) => t.name === escolhido.nome && t.language === escolhido.idioma);
  if (!modelo) return { erro: `O modelo "${escolhido.nome}" não existe mais na conta do WhatsApp.` };
  return (params) => {
    // A variável vazia ou com quebra de linha a Meta recusa.
    const limpos = params.map((p) => p.replace(/\s+/g, " ").trim());
    const recusa = validarParametros(modelo, limpos);
    return recusa ? { erro: recusa } : { canal: acesso.canal, template: escolhido, params: limpos, texto: renderTemplate(modelo.body_text, limpos) };
  };
}

/** O modelo com os dados de uma pessoa, ou por que ela não pode receber. `variaveis` null: o que está gravado não vale. */
export function modeloPara(lido: ModeloLido, variaveis: VariavelDoModelo[] | null, pessoa: Valores): ModeloPronto | { erro: string } {
  if (!variaveis) return { erro: "As variáveis do modelo precisam ser escolhidas de novo." };
  const { valores, falta } = valoresDasVariaveis(variaveis, pessoa);
  return falta ? { erro: `O contato está sem ${falta}, e o modelo usa esse dado.` } : lido(valores);
}

export type EnvioDeTemplate = EnvioQueAbreConversa;

const falha = (motivo: string): EnvioDeTemplate => ({
  ok: false, providerMessageId: null, providerConversationId: null, motivo,
});

/** Entrega um modelo aprovado pelo canal oficial. No Zernio abre (ou reusa) a conversa. */
export async function enviarTemplate(
  canal: CanalOficial, telefone: string, template: TemplateEscolhido, params: string[],
): Promise<EnvioDeTemplate> {
  if (canal.provider === "meta_official" && canal.meta) {
    return { ...await mandarPelaMeta(canal.meta, telefone, modeloParaAMeta(template, params)), providerConversationId: null };
  }
  if (canal.provider === "zernio" && canal.zernio) {
    const accountId = canal.zernio.account_id ?? await contaConectadaNoZernio(canal.zernio, "whatsapp");
    if (!accountId) return falha(SEM_WHATSAPP_NO_ZERNIO);
    return mandarPeloZernio(canal.zernio.api_key, "whatsapp", "", modeloParaOZernio(accountId, telefone, template, params));
  }
  return falha(CANAL_DESLIGADO);
}
