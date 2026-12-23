import { describe, expect, it } from "vitest";
import { recusaDoGmail, recusaDoResend } from "../../supabase/functions/_shared/motivoDoEmail";

// As respostas são as da documentação do Resend (resend.com/docs/api-reference/errors).
const resend = (status: number, name: string, message: string) => recusaDoResend(status, { statusCode: status, name, message });

describe("o Resend não aceitou o e-mail", () => {
  it.each([
    ["chave apagada, no envio", 401, "validation_error", "API key is invalid", "não aceitou a chave salva"],
    ["texto que nem parece chave", 400, "validation_error", "API key is invalid", "não aceitou a chave salva"],
    ["chave suspensa", 403, "suspended_api_key", "This API key is suspended", "não aceitou a chave salva"],
    ["conta sem domínio", 403, "validation_error", "You can only send testing emails to your own email address (a@b.com).", "só envia para o seu próprio e-mail"],
    ["domínio por verificar", 403, "validation_error", "The empresa.com domain is not verified. Please, add and verify your domain.", "ainda não foi verificado"],
    ["limite do dia", 429, "daily_quota_exceeded", "You have exceeded your daily email sending quota.", "por dia"],
    ["limite do mês", 429, "monthly_quota_exceeded", "You have exceeded your monthly email sending quota.", "do mês"],
    ["muitos pedidos", 429, "rate_limit_exceeded", "Too many requests.", "Espere um pouco"],
    ["fora do ar", 500, "application_error", "An unexpected error occurred.", "fora do ar"],
    ["remetente mal escrito", 422, "validation_error", "Invalid `from` field. The email address needs to follow…", "está escrito errado"],
  ])("%s: vale para todos os e-mails da empresa", (_caso, status, name, message, trecho) => {
    const r = resend(status, name, message);
    expect(r.motivo).toContain(trecho);
    expect(r.daConta).toBe(true);
  });

  it("endereço errado e assunto vazio são só deste e-mail", () => {
    expect(resend(422, "validation_error", "Invalid `to` field. The email address needs to follow…")).toEqual({
      motivo: "O endereço de quem recebe não é um e-mail válido.", daConta: false,
    });
    expect(resend(422, "missing_required_field", "Missing `subject` field.").daConta).toBe(false);
  });

  it("a chave que só envia diz por que não dá para ver o domínio", () => {
    expect(resend(401, "restricted_api_key", "This API key is restricted to only send emails.").motivo).toContain("só permite enviar");
  });

  it("resposta que não se entende mostra o código, sem o texto em inglês", () => {
    expect(recusaDoResend(418, null)).toEqual({ motivo: "O Resend não aceitou este e-mail (código 418).", daConta: false });
  });
});

describe("o Gmail não aceitou o e-mail", () => {
  const google = (status: number, reason: string, message = "") => recusaDoGmail(status, JSON.stringify({ error: { code: status, message, errors: [{ reason }] } }));

  it.each([
    ["API desligada", 403, "accessNotConfigured", "", "Gmail API está desligada"],
    ["sem a permissão de enviar", 403, "insufficientPermissions", "", "Falta a permissão de enviar"],
    ["conta sem Gmail", 400, "failedPrecondition", "Mail service not enabled", "não tem o Gmail ligado"],
    ["limite de envios", 429, "rateLimitExceeded", "", "limite de envios"],
    ["limite de envios em 403", 403, "userRateLimitExceeded", "", "limite de envios"],
    ["fora do ar", 503, "backendError", "", "fora do ar"],
  ])("%s: vale para todos os e-mails da empresa", (_caso, status, reason, message, trecho) => {
    const r = google(status, reason, message);
    expect(r.motivo).toContain(trecho);
    expect(r.daConta).toBe(true);
  });

  it("endereço errado é só deste e-mail", () => {
    expect(google(400, "invalidArgument", "Invalid To header")).toEqual({ motivo: "O endereço de quem recebe não é um e-mail válido.", daConta: false });
  });
});
