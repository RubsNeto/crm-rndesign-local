// O nome e o teste das chaves guardadas no cofre (INT-8). Módulo puro: a tela lê por
// src/lib/servicosDoCofre.ts, que o vitest testa.

/**
 * O nome com que a chave fica no cofre. Quem lê procura sempre em minúsculas (o catálogo, as receitas
 * e as conexões): "Resend", digitado no cadastro livre, ficava guardado e nada o usava.
 */
export const nomeDoCofre = (servico: string): string => servico.trim().toLowerCase();

/** Só estes têm um pedido barato que prova a chave. Nos outros, "Testar" só diria que ela existe. */
const COM_TESTE: ReadonlySet<string> = new Set(["anthropic", "elevenlabs"]);
export const temTeste = (servico: string): boolean => COM_TESTE.has(servico);
