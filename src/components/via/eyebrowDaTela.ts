import { createContext } from "react";

/**
 * O rótulo pequeno acima do título das telas: o nome do grupo da tela no menu (Vendas,
 * Atendimento, Conta). A casca diz uma vez, pela rota (`eyebrowDoCaminho`), só na edição
 * que usa o rótulo. Sem valor, a tela fica com o título e mais nada.
 */
export const EyebrowDaTela = createContext<string | null>(null);
