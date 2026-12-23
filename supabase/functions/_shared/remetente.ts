// Por onde o e-mail do CRM sai e quem aparece como remetente. Puro: o envio (_shared/email.ts)
// decide por aqui, e a janela "Novo e-mail" diz o mesmo antes de enviar (src/lib/remetente.ts).

export type ProvedorEmail = "resend" | "gmail";

export interface ConfiguracaoEmail {
  provider: ProvedorEmail;
  from_name: string | null;
  from_email: string | null;
  reply_to: string | null;
  api_base: string | null;
}

/**
 * Provedor efetivo: o configurado, desde que tenha o que precisa. Resend sem
 * chave ou sem remetente cai para o Gmail; Gmail sem conexão fica sem envio.
 */
export function escolherProvedor(
  cfg: { provider: string; from_email: string | null } | null,
  temChaveResend: boolean,
  temConexaoGmail: boolean,
  respondendoNoGmail = false,
): ProvedorEmail | null {
  // A resposta sai da caixa que recebeu: pelo Resend, chegaria como e-mail novo, de outro endereço.
  if (respondendoNoGmail && temConexaoGmail) return "gmail";
  const querResend = cfg?.provider === "resend";
  if (querResend && temChaveResend && cfg?.from_email) return "resend";
  if (temConexaoGmail) return "gmail";
  if (querResend && temChaveResend) return "resend";
  return null;
}

/** "Nome <email>" quando há nome; só o e-mail quando não há. */
export function montarRemetente(nome: string | null | undefined, email: string): string {
  const n = (nome ?? "").trim();
  return n ? `${n} <${email}>` : email;
}
