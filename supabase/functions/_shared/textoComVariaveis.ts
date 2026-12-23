// {{nome}}, {{empresa}} e as outras variáveis dos textos que o CRM manda sozinho:
// mensagem agendada, follow-up, campanha, pesquisa, reunião, e-mail e automação. A tela
// usa a mesma função na prévia, então o que ela mostra é o que sai.
import { escaparHtml } from "./html.ts";
import { nomeDaPessoa } from "./nomeDaPessoa.ts";

export type Valores = Record<string, string | null | undefined>;

export interface Pessoa {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  telefone?: string | null;
  empresa?: string | null;
}

/**
 * Os dados da pessoa em todas as variáveis que um texto pode usar. As telas nasceram com
 * dois jeitos de escrever ({{nome}} e {{contact.first_name}}), e os dois valem em
 * qualquer texto: quem trocar um pelo outro não manda a mensagem com um buraco.
 */
export function valoresDaPessoa(pessoa: Pessoa | null | undefined, mais: Valores = {}): Valores {
  const limpo = (v: string | null | undefined) => (v ?? "").trim();
  const { primeiro: nome, completo } = nomeDaPessoa(pessoa);
  const sobrenome = limpo(pessoa?.last_name);
  const empresa = limpo(pessoa?.empresa);
  const email = limpo(pessoa?.email);
  const telefone = limpo(pessoa?.telefone);
  return {
    nome, sobrenome, nome_completo: completo, empresa, email, telefone,
    "contact.first_name": nome, "contact.last_name": sobrenome, "contact.name": completo,
    "contact.email": email, "contact.phone": telefone, "contact.company_name": empresa, "company.name": empresa,
    ...mais,
  };
}

type Registro = Record<string, unknown> | null | undefined;

/** Os dados da pessoa e qualquer outro campo do que o texto cita, como {{deal.title}} e {{contact.title}}. */
export function valoresDosRegistros(registros: { contact: Registro; company?: Registro; deal?: Registro }): Valores {
  const campos: Valores = {};
  for (const [nome, registro] of Object.entries(registros)) {
    for (const [campo, valor] of Object.entries(registro ?? {})) {
      if (valor !== null && typeof valor !== "object") campos[`${nome}.${campo}`] = String(valor);
    }
  }
  // O nome sai de valoresDaPessoa: no cadastro de quem não tem nome, o campo guarda o telefone.
  delete campos["contact.first_name"];
  const { contact, company } = registros;
  return valoresDaPessoa({
    ...(contact as Pessoa | null), empresa: company?.name as string | null,
    telefone: (contact?.whatsapp_phone ?? contact?.phone) as string | null,
  }, campos);
}

const VARIAVEL = /\{\{\s*([\w.]+)\s*\}\}/g;
/** Marca onde ficou uma variável sem valor. Não existe em texto escrito por gente. */
const VAZIA = "\u0000";
/** No começo da linha ou de um parágrafo de HTML. */
const VAZIA_NO_COMECO = new RegExp(`(^|>)${VAZIA}[ \\t,;:!.]*`, "gm");
const VAZIA_COM_O_ESPACO_ANTES = new RegExp(`[ \\t]*${VAZIA}`, "g");

/**
 * Troca cada {{chave}} pelo valor. A que não tem valor some com o espaço ou a vírgula que
 * sobraria: "Oi {{nome}}, tudo bem?" vira "Oi, tudo bem?". Com `html`, o valor sai
 * escapado, porque o nome pode ter vindo de um formulário público.
 */
export function preencher(texto: string, valores: Valores, { html = false } = {}): string {
  return texto
    .replace(VARIAVEL, (_m, chave: string) => {
      const valor = valores[chave]?.trim();
      return valor ? (html ? escaparHtml(valor) : valor) : VAZIA;
    })
    .replace(VAZIA_NO_COMECO, "$1")
    .replace(VAZIA_COM_O_ESPACO_ANTES, "");
}
