/** O link que a pessoa convidada abre. O id do convite é o segredo: sem o e-mail certo, não serve. */
export const linkDoConvite = (id: string) => `${window.location.origin}/auth?convite=${id}`;

/** O texto que acompanha o link, igual no WhatsApp e no e-mail. */
export function textoDoConvite({ empresa, email, link }: { empresa: string | null | undefined; email: string; link: string }) {
  const deQuem = empresa?.trim() ? ` da empresa ${empresa.trim()}` : "";
  return `Oi! Você recebeu um convite${deQuem} para usar o Flow CRM. Crie a sua conta por este link, com o e-mail ${email}: ${link}`;
}

const DIA = 24 * 60 * 60 * 1000;

/** Quanto falta para o convite vencer, em dias. */
export function prazoDoConvite(expiraEm: string, agora = Date.now()): { vencido: boolean; texto: string } {
  const falta = new Date(expiraEm).getTime() - agora;
  if (falta <= 0) return { vencido: true, texto: "Vencido" };
  const dias = Math.ceil(falta / DIA);
  return { vencido: false, texto: `Vence em ${dias} ${dias === 1 ? "dia" : "dias"}` };
}
