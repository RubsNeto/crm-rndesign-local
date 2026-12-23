// De onde o cliente veio, para a tela: o nome da origem e a campanha guardada em custom_fields.
import { linkHttp } from "../../supabase/functions/_shared/html.ts";
import { NOMES_DAS_ORIGENS, chaveDaOrigem } from "../../supabase/functions/_shared/origens.ts";

export { lerAnuncio } from "../../supabase/functions/_shared/origemDoLead.ts";
export { origemEscrita, rotuloDaOrigem } from "../../supabase/functions/_shared/origens.ts";

/** As que as listas sugerem antes de o primeiro contato chegar por elas. */
export const ORIGENS_SUGERIDAS = ["capture_form", "whatsapp", "meta_ads", "flowcrm", "import", "manual"];

/** No formulário do contato, a conhecida aparece pelo nome, e a que a equipe escreveu, como está. */
export const origemParaEditar = (origem: string | null | undefined) => NOMES_DAS_ORIGENS.get(chaveDaOrigem(origem ?? "")) ?? origem ?? "";

export interface DetalheDaOrigem {
  rotulo: "Campanha" | "Anúncio" | "Termo" | "Página";
  valor: string;
  link: string | null;
}

/** O que há da campanha no contato ou no negócio, na ordem em que aparece. */
export function detalhesDaOrigem(customFields: unknown): DetalheDaOrigem[] {
  const campos = customFields && typeof customFields === "object" ? customFields as Record<string, unknown> : {};
  const ler = (chave: string) => (typeof campos[chave] === "string" || typeof campos[chave] === "number" ? String(campos[chave]).trim() : "");
  const campanha = ler("utm_campaign");
  const anuncio = ler("utm_content");
  const link = linkHttp(ler("anuncio_url"));
  const pagina = linkHttp(ler("landing_page"));
  // Sem o nome da campanha, a Meta manda só o título do anúncio, e ele já é a campanha: não repete.
  const nomeDoAnuncio = anuncio !== campanha ? anuncio : "";
  const detalhes: DetalheDaOrigem[] = [
    { rotulo: "Campanha", valor: campanha, link: null },
    { rotulo: "Anúncio", valor: nomeDoAnuncio || (link ? "Ver anúncio" : ""), link },
    { rotulo: "Termo", valor: ler("utm_term"), link: null },
    { rotulo: "Página", valor: pagina ? pagina.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : ler("landing_page"), link: pagina },
  ];
  return detalhes.filter((d) => d.valor);
}
