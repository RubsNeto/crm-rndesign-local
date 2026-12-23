/**
 * Variável de ambiente da function. Sem citar `Deno` direto, os testes do app também
 * conseguem ler o módulo que usa isto.
 */
export const ambiente = (nome: string): string | undefined =>
  (globalThis as { Deno?: { env: { get(nome: string): string | undefined } } }).Deno?.env.get(nome);
