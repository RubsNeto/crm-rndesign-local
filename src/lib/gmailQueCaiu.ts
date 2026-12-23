// A conta do Gmail que o Google deixou de aceitar (INT-9): a marca que o servidor grava e a frase da tela.
export { ACESSO_CAIU } from "../../supabase/functions/_shared/gmailTokens.ts";

export const textoDoGmailQueCaiu = (email: string) =>
  `O Google deixou de aceitar o acesso de ${email}. Conecte a conta de novo para voltar a receber e enviar por aqui.`;
