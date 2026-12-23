import type { Json } from "@/integrations/supabase/types";
import type { Email, EmailThread } from "@/hooks/useEmails";
import { quandoComHora } from "@/lib/format";

/** Quem está do outro lado da conversa: o contato, ou o endereço de quem mandou o último. */
export function nomeDaConversa(conversa: EmailThread): string {
  if (conversa.contact) {
    const nome = [conversa.contact.first_name, conversa.contact.last_name].filter(Boolean).join(" ").trim();
    if (nome) return nome;
  }
  return conversa.latest.from_email?.trim() || "Sem remetente";
}

/** O que a sincronização trouxe, dito sem "(s)". */
export function avisoDaSincronizacao(novos: number): string {
  if (!novos || novos <= 0) return "Nada novo no Gmail.";
  if (novos === 1) return "1 e-mail novo.";
  return `${novos.toLocaleString("pt-BR")} e-mails novos.`;
}

const enderecos = (para: Json | null | undefined): string[] =>
  Array.isArray(para) ? para.filter((e): e is string => typeof e === "string" && e.trim() !== "") : typeof para === "string" ? [para] : [];

/** Os destinatários gravados (`to_emails` é uma lista de endereços), numa linha. */
export function destinatarios(para: Json | null | undefined): string {
  return enderecos(para).join(", ");
}

/** Quando o e-mail foi. Enquanto não saiu, vale a hora em que entrou no CRM. */
export const instanteDoEmail = (e: Pick<Email, "sent_at" | "created_at">): string => e.sent_at ?? e.created_at;

/** O que aconteceu com o e-mail. O que o provedor recusou também fica gravado. */
export function situacaoDoEmail({ direction, status }: { direction: string; status: string }): string {
  if (direction === "inbound") return "Recebido";
  return status === "failed" ? "Não enviado" : "Enviado";
}

/** O provedor recusou: a lista também mostra, para ninguém contar com um e-mail que não chegou. */
export const naoSaiu = (e: Pick<Email, "direction" | "status">): boolean => e.direction !== "inbound" && e.status === "failed";

/** Quando a mensagem foi: hoje, só a hora; antes, o dia e a hora de Brasília, como nas Conversas. */
export function quandoFoi(instante: string | null | undefined): string {
  return quandoComHora(instante);
}

/** O que a janela de escrever já traz preenchido. */
export interface EmailComecado {
  to?: string;
  subject?: string;
  contactId?: string | null;
  /** A conversa do Gmail. */
  threadId?: string | null;
  /** É uma resposta: a janela diz "Responder", e o modelo escolhido não troca o assunto. */
  resposta?: boolean;
}

/** O assunto da conversa: o primeiro que não veio vazio. */
export function assuntoDaConversa(emails: Email[]): string {
  return emails.find((e) => e.subject?.trim())?.subject?.trim() ?? "";
}

/** A resposta a uma conversa (do mais velho para o mais novo): vai para quem está do outro lado. */
export function respostaPara(emails: Email[]): EmailComecado {
  const doUltimo = [...emails].reverse();
  const recebido = doUltimo.find((e) => e.direction === "inbound" && e.from_email?.trim());
  const enviado = doUltimo.find((e) => enderecos(e.to_emails).length > 0);
  const assunto = assuntoDaConversa(emails);
  return {
    resposta: true,
    to: recebido?.from_email?.trim() ?? enderecos(enviado?.to_emails)[0] ?? "",
    // O Gmail só junta na conversa a resposta com o mesmo assunto.
    subject: /^re:/i.test(assunto) ? assunto : `Re: ${assunto}`.trim(),
    contactId: doUltimo.find((e) => e.contact_id)?.contact_id ?? null,
    threadId: doUltimo.find((e) => e.thread_id)?.thread_id ?? null,
  };
}
