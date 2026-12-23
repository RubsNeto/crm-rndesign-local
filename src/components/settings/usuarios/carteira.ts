import { listaEmTexto } from "@/components/deals/negocio/resumo";

/** O que fica no nome de uma pessoa: os nomes são os da resposta da function `equipe`. */
export interface Carteira {
  contatos: number;
  negocios: number;
  conversas: number;
  tarefas: number;
}

const PARTES: readonly [keyof Carteira, string, string][] = [
  ["contatos", "cliente", "clientes"],
  ["negocios", "negócio aberto", "negócios abertos"],
  ["conversas", "conversa", "conversas"],
  ["tarefas", "tarefa", "tarefas"],
];

/** "12 clientes, 3 negócios abertos e 1 conversa"; vazio quando não há nada. */
export function resumoDaCarteira(c: Partial<Carteira>): string {
  return listaEmTexto(
    PARTES.flatMap(([chave, um, varios]) => {
      const n = c[chave] ?? 0;
      return n > 0 ? [`${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`] : [];
    }),
  );
}
