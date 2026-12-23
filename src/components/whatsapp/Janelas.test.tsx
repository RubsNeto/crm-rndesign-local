import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { Conversation } from "@/hooks/useConversations";

/**
 * As janelas das Conversas rolam por dentro no celular: com o teclado aberto numa tela
 * de 390×844, o botão de confirmar continua ao alcance. Os hooks são de mentira.
 */

const mut = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));
vi.mock("@/hooks/useConversations", async (original) => ({
  ...(await original<typeof import("@/hooks/useConversations")>()),
  usePassarConversa: () => mut,
  useLinkConversationContact: () => mut,
}));
vi.mock("@/hooks/useBuscaDeVinculos", async (original) => ({
  ...(await original<typeof import("@/hooks/useBuscaDeVinculos")>()),
  useBuscaDeContatos: () => ({ data: [], isFetching: false, isError: false }),
}));
vi.mock("@/hooks/useContacts", () => ({ useCreateContact: () => mut, useCheckDuplicateContact: () => mut }));
vi.mock("@/hooks/useMessageTemplates", () => ({
  useMessageTemplates: () => ({ data: { templates: [] }, isLoading: false, error: null }),
  useSendTemplateMessage: () => mut,
}));
vi.mock("@/hooks/useAIConfig", () => ({ useAIConfig: () => ({ data: null }), useUpsertAIConfig: () => mut }));
vi.mock("@/hooks/useDiagnoseAI", async (original) => ({
  ...(await original<typeof import("@/hooks/useDiagnoseAI")>()),
  useDiagnoseAIError: () => mut,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
// O Reportar mostra as categorias só ao admin (quem não é admin lê o aviso).
const pessoa = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => pessoa }));

import { TransferDialog } from "./TransferDialog";
import { LinkContactDialog } from "./LinkContactDialog";
import { SendTemplateDialog } from "./SendTemplateDialog";
import { ReportAIResponseDialog } from "./ReportAIResponseDialog";
import { SO_ADMINISTRADOR_FAZ } from "@/lib/acesso";

const conversa = {
  id: "c1", channel: "whatsapp", phone_number: "5511999990000", channel_contact_name: "Ana",
  contact: null, status: "ai_active", provider: "meta_official",
} as unknown as Conversation;

const rolaPorDentro = (testId: string) =>
  expect(screen.getByTestId(testId)).toHaveClass("max-h-[90dvh]", "overflow-y-auto");

describe("janelas das Conversas no celular", () => {
  it("Transferir rola por dentro", () => {
    render(<TransferDialog conversation={conversa} onOpenChange={vi.fn()} />);
    rolaPorDentro("transfer-dialog");
    expect(screen.getByRole("button", { name: "Transferir" })).toBeInTheDocument();
  });

  it("Vincular contato rola por dentro, e a busca tem nome", () => {
    render(<LinkContactDialog conversation={conversa} onOpenChange={vi.fn()} />);
    rolaPorDentro("link-contact-dialog");
    expect(screen.getByRole("textbox", { name: "Buscar contato" })).toHaveAttribute("placeholder", "Nome, telefone ou e-mail");
  });

  it("Enviar template rola por dentro", () => {
    render(
      <MemoryRouter>
        <SendTemplateDialog conversation={conversa} onOpenChange={vi.fn()} />
      </MemoryRouter>,
    );
    rolaPorDentro("template-dialog");
  });

  it("sem modelo aprovado: quem administra ganha o link para criar, e quem é da equipe lê com quem falar", () => {
    const janela = (
      <MemoryRouter>
        <SendTemplateDialog conversation={conversa} onOpenChange={vi.fn()} />
      </MemoryRouter>
    );
    const { unmount } = render(janela);
    expect(screen.getByRole("link", { name: "Criar um modelo" })).toHaveAttribute("href", "/settings/campaigns?tab=templates");
    unmount();

    pessoa.isAdmin = false;
    render(janela);
    pessoa.isAdmin = true;
    expect(screen.queryByRole("link", { name: "Criar um modelo" })).not.toBeInTheDocument();
    expect(screen.getByTestId("template-vazio")).toHaveTextContent(SO_ADMINISTRADOR_FAZ);
  });

  it("Reportar resposta rola por dentro, e a categoria escolhida diz que está marcada", () => {
    render(<ReportAIResponseDialog messageId="m1" onOpenChange={vi.fn()} />);
    rolaPorDentro("report-ai-dialog");
    const marcadas = screen.getAllByTestId("report-category").filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(marcadas).toHaveLength(1);
  });
});
