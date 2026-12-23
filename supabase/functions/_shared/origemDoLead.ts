// De onde o cliente veio: o anúncio em que tocou, o formulário que preencheu ou o que a
// integração mandou. Tudo vira as mesmas chaves em custom_fields. Quem grava é o banco
// (registrar_origem_do_contato), e vale a primeira origem: um clique novo não troca a campanha.
// O contrato com o Gestor de Tráfego está em docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { cortar } from "./cortar.ts";
import type { Tracking } from "./formRules.ts";
import { linkHttp } from "./html.ts";
import { no, type No } from "./mensagemDaConversa.ts";
import { abrirEnvelope } from "./mensagemEvolution.ts";

/** As chaves da origem em custom_fields. A mesma lista está em chaves_da_origem(), no banco. */
export const CHAVES_DA_ORIGEM = [
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "referrer", "landing_page",
  "ctwa_clid", "anuncio_url", "anuncio_id", "anuncio_campanha_id", "anuncio_conjunto_id", "anuncio_formulario_id", "anuncio_plataforma",
] as const;
export type ChaveDaOrigem = (typeof CHAVES_DA_ORIGEM)[number];
const ehDaOrigem = (chave: string) => (CHAVES_DA_ORIGEM as readonly string[]).includes(chave);

export interface Origem {
  campos: Partial<Record<ChaveDaOrigem, string>>;
  /** O que vai em contacts.source quando foi um anúncio. null: o contato fica com a origem que tem. */
  source: string | null;
}

const TEXTO = 500;
const ID = 100;
const CODIGO_DO_CLIQUE = 200;

/** Texto ou número, sem espaço nas pontas e até o limite. O corpo vem de fora: outro formato vira null. */
function curto(valor: unknown, max = TEXTO): string | null {
  if (typeof valor !== "string" && typeof valor !== "number") return null;
  return cortar(String(valor).trim(), max) || null;
}

/** null quando não sobra nenhuma chave preenchida. */
function origem(campos: Partial<Record<ChaveDaOrigem, string | null | undefined>>, source: string | null = null): Origem | null {
  const cheios = Object.entries(campos).filter(([, v]) => v);
  return cheios.length ? { campos: Object.fromEntries(cheios) as Origem["campos"], source } : null;
}

// ---------------------------------------------------------------------------
// O anúncio que vem junto da mensagem
// ---------------------------------------------------------------------------

/** O anúncio, ou a publicação, em que o cliente tocou para começar a conversa. */
export interface Anuncio {
  tipo: "anuncio" | "publicacao";
  id: string | null;
  titulo: string | null;
  texto: string | null;
  link: string | null;
  /** O código que a Meta dá ao clique (ctwa_clid), só no WhatsApp. */
  clique: string | null;
  /** O nome interno do anúncio e a campanha dele. Só o Zernio manda, e só do anúncio que ele conhece. */
  nome?: string | null;
  campanha?: string | null;
  campanhaId?: string | null;
  conjuntoId?: string | null;
}

/**
 * O `referral` que a Meta manda na mensagem de quem tocou num anúncio. O WhatsApp traz `source_id`; o
 * Instagram e o Messenger, `ad_id`. O link com `ref` (ig.me e m.me) também vem aqui, e não é anúncio.
 */
export function anuncioDaMeta(referral: unknown): Anuncio | null {
  const r = no(referral);
  if (!r) return null;
  const anuncio: Anuncio = {
    tipo: r.source_type === "post" ? "publicacao" : "anuncio",
    id: curto(r.source_id, ID) ?? curto(r.ad_id, ID),
    titulo: curto(r.headline) ?? curto(no(r.ads_context_data)?.ad_title),
    texto: curto(r.body),
    link: linkHttp(r.source_url),
    clique: curto(r.ctwa_clid, CODIGO_DO_CLIQUE),
  };
  return anuncio.id || anuncio.titulo || anuncio.clique ? anuncio : null;
}

/**
 * Na Evolution o anúncio vem em `contextInfo.externalAdReply`, ao lado da mensagem ou dentro dela. O
 * mesmo objeto serve de prévia de link: só é anúncio com o id ou com o código do clique.
 */
export function anuncioDaEvolution(dados: No): Anuncio | null {
  const mensagem = abrirEnvelope(no(dados.message) ?? {});
  const contextos = [dados.contextInfo, mensagem.contextInfo, ...Object.values(mensagem).map((parte) => no(parte)?.contextInfo)];
  for (const contexto of contextos) {
    const a = no(no(contexto)?.externalAdReply);
    if (!a?.sourceId && !a?.ctwaClid) continue;
    return anuncioDaMeta({
      source_type: a.sourceType, source_id: a.sourceId, headline: a.title, body: a.body, source_url: a.sourceUrl, ctwa_clid: a.ctwaClid,
    });
  }
  return null;
}

/** O Zernio repassa o `referral` da Meta e põe ao lado o que sabe do anúncio. */
export function anuncioDoZernio(contexto: unknown): Anuncio | null {
  const anuncio = anuncioDaMeta(no(contexto)?.referral);
  const conhecido = no(no(contexto)?.ad);
  if (!anuncio || !conhecido) return anuncio;
  return {
    ...anuncio, nome: curto(conhecido.name), campanha: curto(conhecido.campaignName),
    campanhaId: curto(conhecido.campaignId, ID), conjuntoId: curto(conhecido.adSetId, ID),
  };
}

/** O que se mostra do anúncio guardado com a mensagem (conversation_messages.anuncio). */
export type AnuncioGuardado = Pick<Anuncio, "tipo" | "titulo" | "texto" | "link">;
export function lerAnuncio(guardado: unknown): AnuncioGuardado | null {
  const a = no(guardado);
  if (!a) return null;
  return { tipo: a.tipo === "publicacao" ? "publicacao" : "anuncio", titulo: curto(a.titulo), texto: curto(a.texto), link: linkHttp(a.link) };
}

/**
 * O anúncio na fala do cliente, para a IA: "Quero saber mais" sozinho não diz de quê. Nunca vai nas
 * instruções, porque o texto vem de fora e pode ser inventado.
 */
export function anuncioNaFala(guardado: unknown): string {
  const a = lerAnuncio(guardado);
  const dizia = [a?.titulo, a?.texto && cortar(a.texto, 300)].filter(Boolean).join(". ");
  if (!a || !dizia) return "";
  return `[O cliente chegou ${a.tipo === "publicacao" ? "pela publicação" : "pelo anúncio"}: "${dizia}"]`;
}

/** A Meta não manda o nome da campanha: sem ele, a campanha é o título do anúncio. */
export function origemDoAnuncio(a: Anuncio, canal: string): Origem | null {
  const publicacao = a.tipo === "publicacao";
  return origem({
    utm_source: "meta",
    utm_medium: publicacao ? "post" : canal === "whatsapp" ? "ctwa" : "direct",
    utm_campaign: a.campanha ?? a.titulo,
    utm_content: a.nome ?? a.titulo,
    ctwa_clid: a.clique,
    anuncio_url: a.link,
    ...(publicacao ? {} : {
      anuncio_id: a.id, anuncio_campanha_id: a.campanhaId, anuncio_conjunto_id: a.conjuntoId, anuncio_plataforma: "meta",
    }),
  }, publicacao ? null : "meta_ads");
}

// ---------------------------------------------------------------------------
// O que o formulário e a integração mandam
// ---------------------------------------------------------------------------

/**
 * O que o formulário de captura trouxe da página. O campo oculto pode ter a campanha fixa dele
 * (`campos`): vale quando o endereço não traz outra.
 */
export function origemDoFormulario({ page_url, ...resto }: Tracking, campos: No = {}): Origem | null {
  const fixos = Object.fromEntries(Object.entries(campos).filter(([chave]) => ehDaOrigem(chave)).map(([chave, v]) => [chave, curto(v)]));
  return origem({ ...fixos, ...resto, ...(page_url ? { landing_page: page_url } : {}) });
}

/** Nomes aceitos em `data.utm` e em `data.ad`, além da própria chave: cada ferramenta escreve do seu jeito. */
const EM_UTM: Partial<Record<ChaveDaOrigem, string[]>> = {
  utm_source: ["source"], utm_medium: ["medium"], utm_campaign: ["campaign"], utm_content: ["content"], utm_term: ["term"],
};
const EM_AD: Partial<Record<ChaveDaOrigem, string[]>> = {
  utm_campaign: ["campaign_name", "campaignName"],
  utm_content: ["ad_name", "adName"],
  anuncio_id: ["ad_id", "adId", "id"],
  anuncio_campanha_id: ["campaign_id", "campaignId"],
  anuncio_conjunto_id: ["adset_id", "adsetId", "ad_set_id", "adSetId", "adgroup_id", "adGroupId"],
  anuncio_formulario_id: ["form_id", "formId", "leadgen_form_id"],
  anuncio_plataforma: ["platform", "plataforma", "network"],
};
const OUTROS_NOMES: Partial<Record<ChaveDaOrigem, string[]>> = { referrer: ["referer"], landing_page: ["page_url"] };

const DA_META = new Set(["meta", "facebook", "instagram", "fb", "ig", "messenger", "whatsapp"]);

/** "Facebook Ads" e "Instagram" são a Meta; "Google Ads" vira "google". */
function plataforma(bruta: string | undefined): string | null {
  const limpa = (bruta ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_ads$/, "").slice(0, 30);
  return DA_META.has(limpa) ? "meta" : limpa || null;
}

/**
 * A origem no `data` do webhook de entrada. Do mais explícito ao mais solto: `data.utm` e `data.ad`, o
 * topo de `data`, o bloco da pessoa e os campos extras.
 */
export function origemDoLead(dados: No, pessoa: No): Origem | null {
  const utm = no(dados.utm) ?? no(pessoa.utm);
  const ad = no(dados.ad) ?? no(pessoa.ad);
  const soltos = [dados, pessoa, no(dados.custom_fields), no(pessoa.custom_fields)];
  const campos: Origem["campos"] = {};
  for (const chave of CHAVES_DA_ORIGEM) {
    const nomes = [chave, ...(OUTROS_NOMES[chave] ?? [])];
    const lugares: [No | null, string[]][] = [
      [utm, [...(EM_UTM[chave] ?? []), ...nomes]], [ad, EM_AD[chave] ?? []], ...soltos.map((s): [No | null, string[]] => [s, nomes]),
    ];
    const max = chave.endsWith("_id") ? ID : TEXTO;
    const achado = lugares.flatMap(([onde, chaves]) => chaves.map((c) => curto(onde?.[c], max))).find(Boolean);
    if (achado) campos[chave] = achado;
  }

  // Só a plataforma, sem id nenhum, não diz qual foi o anúncio.
  const deAnuncio = !!(campos.anuncio_id || campos.anuncio_campanha_id || campos.anuncio_conjunto_id || campos.anuncio_formulario_id);
  const rede = plataforma(campos.anuncio_plataforma) ?? "meta";
  return origem({
    ...campos,
    anuncio_url: linkHttp(campos.anuncio_url),
    utm_source: campos.utm_source ?? (deAnuncio ? rede : null),
    anuncio_plataforma: deAnuncio ? rede : null,
  }, deAnuncio ? `${rede}_ads` : null);
}

// ---------------------------------------------------------------------------
// A gravação
// ---------------------------------------------------------------------------

/** Os campos extras sem a origem: ela entra só por registrarOrigem, que não mistura duas campanhas. */
export const semAOrigem = (campos: No): No => Object.fromEntries(Object.entries(campos).filter(([chave]) => !ehDaOrigem(chave)));

/** O contato que nasce agora já entra com a origem, e o aviso de contato novo sai com a campanha. */
export function comOrigem(novo: No, de: Origem | null): No {
  if (!de) return novo;
  return { ...novo, source: de.source ?? novo.source, custom_fields: { ...(no(novo.custom_fields) ?? {}), ...de.campos } };
}

/**
 * Grava a origem no contato que ainda não tem uma, e nos negócios abertos dele. Diz se gravou. O
 * lead vale mais que a campanha: a falha fica no log e não interrompe a entrada.
 */
export async function registrarOrigem(admin: SupabaseClient, orgId: string, contatoId: string, de: Origem): Promise<boolean> {
  const { data, error } = await admin.rpc("registrar_origem_do_contato", {
    p_org: orgId, p_contact: contatoId, p_campos: de.campos, p_origem: de.source,
  });
  if (error) console.error(`[origem] contato ${contatoId} ficou sem a campanha: ${error.message}`);
  return data === true;
}
