import { describe, expect, it } from "vitest";
import { CHANNEL_META } from "@/components/whatsapp/ChannelBadge";
import { detalhesDaOrigem, ORIGENS_SUGERIDAS, origemEscrita, origemParaEditar, rotuloDaOrigem } from "./origem";

describe("o nome da origem", () => {
  it.each([
    ["whatsapp", "WhatsApp"], ["meta_ads", "Anúncio na Meta"], ["capture_form", "Formulário de captura"], ["Instagram", "Instagram"],
    ["indicação", "Indicação"], ["webhook: n8n", "Webhook: n8n"], ["Sem origem", "Sem origem"], ["constructor", "Constructor"], ["", ""],
  ])("%s aparece como %s", (origem, nome) => expect(rotuloDaOrigem(origem)).toBe(nome));

  it("a de canal tem o nome que o canal tem na tela", () => {
    for (const [canal, { label }] of Object.entries(CHANNEL_META)) expect(rotuloDaOrigem(canal)).toBe(label);
  });

  it("as sugeridas têm nome", () => {
    expect(ORIGENS_SUGERIDAS.filter((o) => rotuloDaOrigem(o).includes("_") || rotuloDaOrigem(o) === o)).toEqual([]);
  });

  it("no formulário do contato, salvar sem mexer não muda a origem", () => {
    for (const origem of ["meta_ads", "whatsapp", "indicação", "webhook: n8n"]) expect(origemEscrita(origemParaEditar(origem))).toBe(origem);
    expect(origemParaEditar("meta_ads")).toBe("Anúncio na Meta");
    expect(origemParaEditar(null)).toBe("");
  });
  it("o nome escrito à mão é a mesma origem que o CRM grava", () => {
    expect(origemEscrita(" WhatsApp ")).toBe("whatsapp");
    expect(origemEscrita("anúncio na meta")).toBe("meta_ads");
    expect(origemEscrita("Feira")).toBe("Feira");
    expect(origemEscrita("  ")).toBeNull();
  });
});

describe("a campanha", () => {
  it("campanha, anúncio, termo e página, só o que há", () => {
    expect(detalhesDaOrigem({
      utm_source: "meta", utm_campaign: "Implantes", utm_content: "Vídeo 2", utm_term: "implante", anuncio_url: "https://fb.me/a",
      landing_page: "https://www.clinica.com.br/implantes/", anuncio_id: "1", cor: "azul",
    })).toEqual([
      { rotulo: "Campanha", valor: "Implantes", link: null },
      { rotulo: "Anúncio", valor: "Vídeo 2", link: "https://fb.me/a" },
      { rotulo: "Termo", valor: "implante", link: null },
      { rotulo: "Página", valor: "clinica.com.br/implantes", link: "https://www.clinica.com.br/implantes/" },
    ]);
    expect(detalhesDaOrigem({ cor: "azul" })).toEqual([]);
    for (const vazio of [null, undefined, "x", ["utm_campaign"]]) expect(detalhesDaOrigem(vazio)).toEqual([]);
  });
  it("o anúncio com o mesmo nome da campanha não se repete, e o link dele continua", () => {
    const campos = { utm_campaign: "Consulta grátis", utm_content: "Consulta grátis" };
    expect(detalhesDaOrigem(campos)).toEqual([{ rotulo: "Campanha", valor: "Consulta grátis", link: null }]);
    expect(detalhesDaOrigem({ ...campos, anuncio_url: "https://fb.me/a" })[1]).toEqual({ rotulo: "Anúncio", valor: "Ver anúncio", link: "https://fb.me/a" });
  });
  it("endereço que não é de página aparece como texto, sem link", () => {
    expect(detalhesDaOrigem({ landing_page: "javascript:alert(1)", anuncio_url: "javascript:alert(1)" })).toEqual([
      { rotulo: "Página", valor: "javascript:alert(1)", link: null },
    ]);
  });
});
