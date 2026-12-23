// As variáveis que cada tela oferece nos textos que o CRM manda sozinho. Quem troca é o
// mesmo código do envio (supabase/functions/_shared/textoComVariaveis.ts): a prévia
// mostra o que o cliente recebe.
export { preencher, valoresDaPessoa, type Valores } from "../../supabase/functions/_shared/textoComVariaveis.ts";

export interface VariavelMensagem {
  chave: string;
  rotulo: string;
}

/** Da mensagem agendada. */
export const VARIAVEIS_MENSAGEM = [
  { chave: "contact.first_name", rotulo: "Primeiro nome" },
  { chave: "contact.last_name", rotulo: "Sobrenome" },
  { chave: "contact.name", rotulo: "Nome completo" },
] as const satisfies readonly VariavelMensagem[];

/** Do follow-up. */
export const VARIAVEIS_FOLLOWUP = [
  { chave: "nome", rotulo: "Primeiro nome" },
  { chave: "empresa", rotulo: "Empresa" },
  { chave: "agente", rotulo: "Atendente" },
] as const satisfies readonly VariavelMensagem[];

/** Da campanha sem modelo aprovado. */
export const VARIAVEIS_CAMPANHA = [
  { chave: "nome", rotulo: "Primeiro nome" },
  { chave: "empresa", rotulo: "Empresa" },
] as const satisfies readonly VariavelMensagem[];
