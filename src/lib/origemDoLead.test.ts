// De onde o cliente veio (_shared/origemDoLead.ts): o anúncio da mensagem, o formulário e a integração.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import {
  anuncioDaEvolution, anuncioDaMeta, anuncioDoZernio, anuncioNaFala, CHAVES_DA_ORIGEM, comOrigem, lerAnuncio, origemDoAnuncio,
  origemDoFormulario, origemDoLead, registrarOrigem, semAOrigem,
} from "../../supabase/functions/_shared/origemDoLead";

const REFERRAL = {
  source_url: "https://fb.me/abc", source_type: "ad", source_id: "120210", headline: "Consulta grátis", body: "Agende agora",
  media_type: "image", image_url: "https://scontent.xx/a.jpg", ctwa_clid: "ARAb123",
};
const ANUNCIO = {
  tipo: "anuncio", id: "120210", titulo: "Consulta grátis", texto: "Agende agora", link: "https://fb.me/abc", clique: "ARAb123",
};

it("as chaves da origem são as mesmas do banco", () => {
  const sql = readFileSync("supabase/migrations/20261221204800_origem_do_lead.sql", "utf8");
  const lista = sql.slice(sql.indexOf("chaves_da_origem()")).match(/ARRAY\[([\s\S]*?)\]/)![1];
  expect([...lista.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual([...CHAVES_DA_ORIGEM]);
});

describe("o anúncio que vem com a mensagem", () => {
  it("Meta: o clique no anúncio, e a mensagem comum sem ele", () => {
    expect(anuncioDaMeta(REFERRAL)).toEqual(ANUNCIO);
    expect(anuncioDaMeta(undefined)).toBeNull();
    expect(anuncioDaMeta({})).toBeNull();
  });

  it("Meta: algumas contas não recebem o código do clique, e o título já basta", () => {
    expect(anuncioDaMeta({ source_type: "ad", headline: "Promo" })).toMatchObject({ titulo: "Promo", id: null, clique: null });
  });

  it("Instagram e Messenger: o id e o título vêm em outros campos", () => {
    const direct = { ad_id: "77", source: "ADS", type: "OPEN_THREAD", ads_context_data: { ad_title: "Curso de outono", post_id: "1" } };
    expect(anuncioDaMeta(direct)).toMatchObject({ tipo: "anuncio", id: "77", titulo: "Curso de outono" });
  });
  it("o link do Instagram com ref não é anúncio", () => {
    expect(anuncioDaMeta({ ref: "bio", source: "IGME-SOURCE-LINK", type: "OPEN_THREAD" })).toBeNull();
  });

  it("Evolution: dentro da mensagem, ao lado dela ou na conversa com mensagens temporárias", () => {
    const externalAdReply = { title: "Consulta grátis", body: "Agende agora", sourceType: "ad", sourceId: "120210", sourceUrl: "https://fb.me/abc", ctwaClid: "ARAb123" };
    const contextInfo = { externalAdReply };
    const texto = { extendedTextMessage: { text: "Quero saber mais", contextInfo } };
    expect(anuncioDaEvolution({ message: texto })).toEqual(ANUNCIO);
    expect(anuncioDaEvolution({ contextInfo, message: { conversation: "Quero saber mais" } })).toEqual(ANUNCIO);
    expect(anuncioDaEvolution({ message: { ephemeralMessage: { message: texto } } })).toEqual(ANUNCIO);
    expect(anuncioDaEvolution({ message: { conversation: "Oi" } })).toBeNull();
  });
  it("Evolution: a prévia de um link e o anúncio da mensagem citada não contam", () => {
    const previa = { externalAdReply: { title: "Site legal", sourceUrl: "https://x.com" } };
    expect(anuncioDaEvolution({ message: { extendedTextMessage: { text: "olha", contextInfo: previa } } })).toBeNull();
    const citada = { quotedMessage: { extendedTextMessage: { contextInfo: { externalAdReply: { sourceId: "9", title: "De outro" } } } } };
    expect(anuncioDaEvolution({ message: { extendedTextMessage: { text: "sobre isso", contextInfo: citada } } })).toBeNull();
  });

  it("Zernio: o mesmo da Meta, com a campanha quando ele conhece o anúncio", () => {
    expect(anuncioDoZernio({ referral: REFERRAL })).toEqual(ANUNCIO);
    const ad = { adId: "120210", name: "Vídeo 2", synced: true, campaignId: "C1", campaignName: "[CONV] Implantes", adSetId: "S1", adSetName: "Quente" };
    expect(anuncioDoZernio({ referral: REFERRAL, ad })).toEqual({ ...ANUNCIO, nome: "Vídeo 2", campanha: "[CONV] Implantes", campanhaId: "C1", conjuntoId: "S1" });
    expect(anuncioDoZernio({ referral: { ref: "bio" }, ad: { adId: null, name: null } })).toBeNull();
    expect(anuncioDoZernio(undefined)).toBeNull();
  });

  it("vem de fora: endereço que não é de página e formato errado ficam de fora, e o texto longo é cortado", () => {
    const a = anuncioDaMeta({ source_id: 42, headline: { texto: "x" }, body: `${"a".repeat(499)}😀`, source_url: "javascript:alert(1)" });
    expect(a).toEqual({ tipo: "anuncio", id: "42", titulo: null, texto: "a".repeat(499), link: null, clique: null });
  });
});

describe("o anúncio guardado com a mensagem", () => {
  it("a tela lê o que se mostra, e o endereço que não é de página não vira link", () => {
    expect(lerAnuncio({ ...ANUNCIO, tipo: "publicacao" })).toEqual({ tipo: "publicacao", titulo: "Consulta grátis", texto: "Agende agora", link: "https://fb.me/abc" });
    expect(lerAnuncio({ titulo: "x", link: "javascript:alert(1)" })).toEqual({ tipo: "anuncio", titulo: "x", texto: null, link: null });
    expect(lerAnuncio(null)).toBeNull();
  });
  it("a IA lê o título e o começo do texto; sem nenhum dos dois, nada", () => {
    expect(anuncioNaFala(ANUNCIO)).toBe('[O cliente chegou pelo anúncio: "Consulta grátis. Agende agora"]');
    expect(anuncioNaFala({ tipo: "publicacao", titulo: "Novidade" })).toBe('[O cliente chegou pela publicação: "Novidade"]');
    expect(anuncioNaFala({ tipo: "anuncio", texto: "a".repeat(500) })).toHaveLength('[O cliente chegou pelo anúncio: ""]'.length + 300);
    expect(anuncioNaFala({ tipo: "anuncio", id: "1" })).toBe("");
  });
});

describe("a origem do anúncio", () => {
  it("sem o nome da campanha, vale o título do anúncio", () => {
    expect(origemDoAnuncio(anuncioDaMeta(REFERRAL)!, "whatsapp")).toEqual({
      source: "meta_ads",
      campos: {
        utm_source: "meta", utm_medium: "ctwa", utm_campaign: "Consulta grátis", utm_content: "Consulta grátis", ctwa_clid: "ARAb123",
        anuncio_url: "https://fb.me/abc", anuncio_id: "120210", anuncio_plataforma: "meta",
      },
    });
  });
  it("com a campanha do Zernio, os ids dela vão junto", () => {
    const a = { ...anuncioDaMeta(REFERRAL)!, nome: "Vídeo 2", campanha: "[CONV] Implantes", campanhaId: "C1", conjuntoId: "S1" };
    expect(origemDoAnuncio(a, "instagram")?.campos).toMatchObject({
      utm_medium: "direct", utm_campaign: "[CONV] Implantes", utm_content: "Vídeo 2", anuncio_campanha_id: "C1", anuncio_conjunto_id: "S1",
    });
  });
  it("publicação não é anúncio: guarda de onde veio sem mudar a origem do contato nem somar no anúncio", () => {
    const o = origemDoAnuncio(anuncioDaMeta({ ...REFERRAL, source_type: "post" })!, "whatsapp")!;
    expect(o.source).toBeNull();
    expect(o.campos).toMatchObject({ utm_medium: "post", utm_campaign: "Consulta grátis" });
    expect(Object.keys(o.campos).filter((c) => /^anuncio_(?!url)/.test(c))).toEqual([]);
  });
});

describe("o que o formulário e a integração mandam", () => {
  it("formulário: a página vira landing_page, e sem nada não há origem", () => {
    expect(origemDoFormulario({ utm_source: "google", gclid: "G1", page_url: "https://site.com/lp" })).toEqual({
      source: null, campos: { utm_source: "google", gclid: "G1", landing_page: "https://site.com/lp" },
    });
    expect(origemDoFormulario({})).toBeNull();
  });
  it("formulário: a campanha fixa do campo oculto vale quando o endereço não traz outra", () => {
    const campos = { utm_campaign: "Feira 2026", utm_term: "", interesse: "Plano anual" };
    expect(origemDoFormulario({}, campos)?.campos).toEqual({ utm_campaign: "Feira 2026" });
    expect(origemDoFormulario({ utm_campaign: "Google" }, campos)?.campos).toEqual({ utm_campaign: "Google" });
  });

  // O corpo do contrato, em docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md.
  const LEAD = {
    name: "Ana Souza", email: "ana@exemplo.com.br", source: "meta_ads",
    utm: { source: "facebook", medium: "paid", campaign: "[CONV] Implantes", content: "Vídeo depoimento 2", term: null },
    ad: { platform: "meta", campaign_id: "1202001", adset_id: "1202002", ad_id: "1202003", form_id: "77" },
    custom_fields: { cor: "azul" },
  };
  it("integração: data.utm e data.ad viram as mesmas chaves", () => {
    expect(origemDoLead(LEAD, LEAD)).toEqual({
      source: "meta_ads",
      campos: {
        utm_source: "facebook", utm_medium: "paid", utm_campaign: "[CONV] Implantes", utm_content: "Vídeo depoimento 2",
        anuncio_id: "1202003", anuncio_campanha_id: "1202001", anuncio_conjunto_id: "1202002", anuncio_formulario_id: "77", anuncio_plataforma: "meta",
      },
    });
  });
  it("o mais explícito vence: data.utm, o topo, o bloco da pessoa e os campos extras", () => {
    const pessoa = { utm_campaign: "Pessoa", custom_fields: { utm_medium: "cpc" } };
    expect(origemDoLead({ utm: { campaign: "Bloco" }, utm_campaign: "Topo", lead: pessoa }, pessoa)?.campos.utm_campaign).toBe("Bloco");
    expect(origemDoLead({ utm_campaign: "Topo", lead: pessoa }, pessoa)?.campos).toEqual({ utm_campaign: "Topo", utm_medium: "cpc" });
    expect(origemDoLead({ lead: pessoa }, pessoa)?.campos.utm_campaign).toBe("Pessoa");
  });
  it("o rastreio do clique entra junto, com os nomes que as páginas usam", () => {
    const d = { gclid: "G1", referer: "https://google.com/", page_url: "https://site.com/lp" };
    expect(origemDoLead(d, d)).toEqual({ source: null, campos: { gclid: "G1", referrer: "https://google.com/", landing_page: "https://site.com/lp" } });
  });
  it.each([["Google Ads", "google_ads"], ["Facebook Ads", "meta_ads"], ["Instagram", "meta_ads"], ["TikTok", "tiktok_ads"], [undefined, "meta_ads"]])(
    "a rede %s vira a origem %s", (platform, source) => {
      expect(origemDoLead({ ad: { platform, ad_id: "A1" } }, {})?.source).toBe(source);
    });
  it("só a rede, sem o id do anúncio, não diz de onde veio", () => {
    expect(origemDoLead({ ad: { platform: "meta" } }, {})).toBeNull();
    expect(origemDoLead({ email: "a@b.c", source: "site" }, {})).toBeNull();
  });
});

describe("a gravação", () => {
  it("os campos extras seguem sem a origem", () => {
    expect(semAOrigem({ utm_campaign: "X", anuncio_id: "1", cor: "azul" })).toEqual({ cor: "azul" });
  });
  it("o contato novo nasce com a origem, sem perder o que já trazia", () => {
    const novo = { first_name: "Ana", source: "whatsapp", custom_fields: { channel: "whatsapp" } };
    expect(comOrigem(novo, { source: "meta_ads", campos: { utm_campaign: "X" } })).toEqual({
      first_name: "Ana", source: "meta_ads", custom_fields: { channel: "whatsapp", utm_campaign: "X" },
    });
    expect(comOrigem(novo, { source: null, campos: { utm_campaign: "X" } }).source).toBe("whatsapp");
    expect(comOrigem(novo, null)).toBe(novo);
  });
  it("quem decide se grava é o banco, e a falha dele não interrompe a entrada", async () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const b = bancoFalso(undefined, { registrar_origem_do_contato: () => true });
    expect(await registrarOrigem(b.admin, "org-1", "c1", { source: "meta_ads", campos: { utm_campaign: "X" } })).toBe(true);
    expect(b.chamadas).toEqual([["registrar_origem_do_contato", { p_org: "org-1", p_contact: "c1", p_campos: { utm_campaign: "X" }, p_origem: "meta_ads" }]]);
    const caiu = { rpc: async () => ({ data: null, error: { message: "fora do ar" } }) } as never;
    expect(await registrarOrigem(caiu, "org-1", "c1", { source: null, campos: { gclid: "G" } })).toBe(false);
    expect(erro).toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
