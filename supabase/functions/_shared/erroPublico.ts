// O que quem chamou pode saber de um erro que a gente não previu (SEG-12, INT-22). A mensagem do
// banco traz nome de tabela, de coluna e às vezes o dado do cliente: ela não sai daqui.
//
// Módulo puro: o vitest testa em src/lib/erroPublico.test.ts.

export interface ErroPublico {
  status: 409 | 422 | 500;
  frase: string;
}

export function erroPublico(onde: string, e: unknown): ErroPublico {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  // Do banco, só o código, até no log: a mensagem dele pode trazer nome, e-mail e telefone.
  console.error(`[${onde}] ${code ? `erro do banco (código ${code})` : message ?? String(e)}`);
  if (code === "23505") return { status: 409, frase: "Já existe um registro igual a este." };
  // Classes 22 e 23 do Postgres: o dado que veio não serve. Repetir a chamada não resolve.
  if (/^2[23]/.test(code ?? "")) return { status: 422, frase: "Um dos campos veio com um valor que o CRM não aceita." };
  return { status: 500, frase: "Não deu para concluir agora. Tente de novo em instantes." };
}
