import { describe, expect, it } from "vitest";
import type { Email } from "@/hooks/useEmails";
import { respostaPara } from "./caixaDeEmail";

const email = (extra: Partial<Email>): Email => ({
  id: "e1", org_id: "org-1", thread_id: "t1", contact_id: null, deal_id: null, user_id: "u1", direction: "inbound", subject: "Proposta",
  from_email: "ana@cliente.com", to_emails: ["eu@empresa.com"], body_html: null, provider: "gmail", status: "received", open_count: 0,
  is_demo: false, sent_at: null, created_at: "2026-11-09T13:00:00Z", ...extra,
});
const enviado = (extra: Partial<Email> = {}) => email({ direction: "outbound", from_email: "eu@empresa.com", to_emails: ["ana@cliente.com"], ...extra });

describe("respostaPara", () => {
  it("responde a quem escreveu por último, na mesma conversa e com o contato dela", () => {
    expect(respostaPara([email({ contact_id: "c1" }), email({ from_email: " bia@cliente.com " }), enviado()])).toEqual({
      resposta: true, to: "bia@cliente.com", subject: "Re: Proposta", contactId: "c1", threadId: "t1",
    });
  });

  it("só com e-mails enviados, vai para quem os recebeu", () => {
    expect(respostaPara([enviado({ thread_id: null })])).toMatchObject({ to: "ana@cliente.com", threadId: null });
  });

  it("não repete o Re:, e sem assunto fica só ele", () => {
    expect(respostaPara([email({ subject: "RE: Proposta" })]).subject).toBe("RE: Proposta");
    expect(respostaPara([email({ subject: null })]).subject).toBe("Re:");
  });
});
