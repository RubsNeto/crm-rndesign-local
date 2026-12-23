// Por que o e-mail não saiu, em português e com o que fazer. O Resend e o Gmail respondem
// em inglês, e o Resend usa o mesmo nome de erro (validation_error) para coisas diferentes:
// ali quem decide é a frase dele (resend.com/docs/api-reference/errors).

export interface RecusaDoEmail {
  motivo: string;
  /** O problema é da conta de e-mail da empresa, não deste destinatário: os outros também não sairiam. */
  daConta: boolean;
}

const LUGAR = "Configurações > E-mail";
export const GMAIL_VENCEU = `A conexão com o Gmail venceu. Conecte a conta de novo em ${LUGAR}.`;
/** A chave que só envia não lê os domínios da conta. */
export const RESEND_SO_ENVIA =
  "A chave salva só permite enviar, e conferir o domínio pede acesso total. Crie uma chave \"Full access\" no Resend ou veja o domínio direto lá.";
const CHAVE_DO_RESEND = `O Resend não aceitou a chave salva. Crie outra no site dele e guarde em ${LUGAR}.`;

const daConta = (motivo: string): RecusaDoEmail => ({ motivo, daConta: true });
const desteEmail = (motivo: string): RecusaDoEmail => ({ motivo, daConta: false });

export function recusaDoResend(status: number, corpo: unknown): RecusaDoEmail {
  const { name = "", message = "" } = (corpo ?? {}) as { name?: string; message?: string };
  // Chave que não existe volta 401 no envio, e 400 no resto e quando nem parece uma chave.
  if (/api key is (invalid|not active)|missing api key/i.test(message) || name === "suspended_api_key") return daConta(CHAVE_DO_RESEND);
  if (name === "restricted_api_key") return daConta(RESEND_SO_ENVIA);
  if (/only send testing emails/i.test(message)) {
    return daConta(`O Resend só envia para o seu próprio e-mail enquanto o domínio não é verificado. Verifique em ${LUGAR}.`);
  }
  if (/domain is not verified/i.test(message)) {
    return daConta(`O domínio do e-mail da empresa ainda não foi verificado no Resend. Verifique em ${LUGAR}.`);
  }
  if (name === "daily_quota_exceeded") return daConta("O limite de e-mails por dia da sua conta do Resend acabou. Ele volta amanhã ou com um plano maior.");
  if (name === "monthly_quota_exceeded") return daConta("O limite de e-mails do mês da sua conta do Resend acabou. Aumente o plano no Resend para continuar.");
  if (status === 429) return daConta("Muitos e-mails ao mesmo tempo. Espere um pouco e tente de novo.");
  if (status === 401 || status === 403) return daConta(CHAVE_DO_RESEND);
  if (status >= 500) return daConta("O Resend está fora do ar agora. Tente de novo em alguns minutos.");
  if (/`?from`? field/i.test(message)) return daConta(`O e-mail da empresa está escrito errado. Acerte em ${LUGAR}.`);
  if (/`?to`? field/i.test(message)) return desteEmail("O endereço de quem recebe não é um e-mail válido.");
  if (/`?subject`? field/i.test(message)) return desteEmail("O e-mail está sem assunto.");
  return desteEmail(`O Resend não aceitou este e-mail (código ${status}).`);
}

export function recusaDoGmail(status: number, corpo: string): RecusaDoEmail {
  // O acesso é renovado antes de chegar aqui; se nem isso der, quem envia diz que a conexão venceu.
  if (status === 401) return daConta("O Gmail não aceitou o acesso desta vez. Tente de novo.");
  if (/accessNotConfigured|SERVICE_DISABLED/.test(corpo)) {
    return daConta("A Gmail API está desligada no projeto do Google da empresa. Ligue no Google Cloud e tente de novo.");
  }
  if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(corpo)) {
    return daConta(`Falta a permissão de enviar pelo Gmail. Conecte a conta de novo em ${LUGAR} e marque todas as permissões.`);
  }
  if (/Mail service not enabled/i.test(corpo)) return daConta("Esta conta do Google não tem o Gmail ligado. Conecte outra.");
  if (status === 429 || /rateLimitExceeded|dailyLimitExceeded|quotaExceeded/i.test(corpo)) {
    return daConta("Esta conta do Gmail chegou ao limite de envios. Tente de novo mais tarde.");
  }
  if (status === 403) return daConta(`O Gmail não deixou enviar por esta conta. Conecte de novo em ${LUGAR}.`);
  if (status >= 500) return daConta("O Gmail está fora do ar agora. Tente de novo em alguns minutos.");
  if (/invalid to header/i.test(corpo)) return desteEmail("O endereço de quem recebe não é um e-mail válido.");
  return desteEmail(`O Gmail não aceitou este e-mail (código ${status}).`);
}
