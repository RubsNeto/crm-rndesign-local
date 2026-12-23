import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ComposeEmailDialog } from "./ComposeEmailDialog";

const enviar = vi.hoisted(() => ({ mutateAsync: vi.fn(), isPending: false }));
const conta = vi.hoisted(() => ({
  config: null as { provider: string; from_email: string | null } | null | undefined,
  temChave: false as boolean | undefined,
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/select", async () => await import("@/test/selectDeTeste"));
vi.mock("@/hooks/useEmails", () => ({ useSendEmail: () => enviar }));
vi.mock("@/hooks/useEmailSettings", () => ({ useEmailSettings: () => ({ data: conta.config }) }));
vi.mock("@/hooks/useOrgApiKey", () => ({ useOrgApiKey: () => ({ data: conta.temChave }) }));
vi.mock("@/hooks/useEmailConnection", () => ({ useEmailConnection: () => ({ data: { id: "cx1", email: "eu@empresa.com" } }) }));
vi.mock("@/hooks/useEmailTemplates", () => ({
  useEmailTemplates: () => ({
    data: [{ id: "m1", name: "Retorno", subject: "Sobre a proposta", body_html: "<p>Oi</p>" }],
  }),
}));

beforeEach(() => {
  enviar.mutateAsync = vi.fn().mockResolvedValue({ ok: true, thread_id: "g42" });
  enviar.isPending = false;
  conta.config = null;
  conta.temChave = false;
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

function preencher() {
  fireEvent.change(screen.getByLabelText("Para"), { target: { value: " ana@cliente.com " } });
  fireEvent.change(screen.getByLabelText("Assunto"), { target: { value: "Proposta" } });
  fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "<p>Segue</p>" } });
}

describe("ComposeEmailDialog", () => {
  it("'Novo e-mail' com Para, Modelo, Assunto e Mensagem; rola por dentro no celular", () => {
    render(<ComposeEmailDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole("heading", { name: "Novo e-mail" })).toBeInTheDocument();
    expect(screen.getByLabelText("Para")).toHaveAttribute("type", "email");
    expect(screen.getByRole("combobox", { name: "Modelo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mensagem").tagName).toBe("TEXTAREA");
    expect(screen.getByTestId("compose-dialog")).toHaveClass("max-h-[90dvh]", "overflow-y-auto");
    expect(document.body.textContent).not.toMatch(/template|email\b/i);
  });

  it("escolher um modelo preenche o assunto e a mensagem", () => {
    render(<ComposeEmailDialog open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Modelo" }), { target: { value: "m1" } });
    expect(screen.getByLabelText("Assunto")).toHaveValue("Sobre a proposta");
    expect(screen.getByLabelText("Mensagem")).toHaveValue("<p>Oi</p>");
  });

  it("com aoEnviar: passa a conversa do enviado, fecha e não avisa", async () => {
    const aoEnviar = vi.fn();
    const fechar = vi.fn();
    render(<ComposeEmailDialog open onOpenChange={fechar} aoEnviar={aoEnviar} />);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(aoEnviar).toHaveBeenCalledWith("g42"));
    expect(enviar.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ to: "ana@cliente.com", subject: "Proposta", body_html: "<p>Segue</p>" }),
    );
    expect(fechar).toHaveBeenCalledWith(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("com aoEnviar e sem conversa na resposta: passa null", async () => {
    enviar.mutateAsync = vi.fn().mockResolvedValue({ ok: true, thread_id: null });
    const aoEnviar = vi.fn();
    render(<ComposeEmailDialog open onOpenChange={() => {}} aoEnviar={aoEnviar} />);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(aoEnviar).toHaveBeenCalledWith(null));
  });

  it("sem aoEnviar, avisa 'E-mail enviado.'", async () => {
    render(<ComposeEmailDialog open onOpenChange={() => {}} />);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("E-mail enviado."));
  });

  describe("de onde o e-mail sai", () => {
    const RESPOSTA = { resposta: true, to: "ana@cliente.com", subject: "Re: Proposta", contactId: "c1", threadId: "t1" };
    const janela = () => screen.getByTestId("compose-dialog");

    it("sem o Resend, da conta do Gmail", () => {
      render(<ComposeEmailDialog open onOpenChange={() => {}} />);
      expect(janela()).toHaveTextContent("Enviado pela sua conta do Gmail, eu@empresa.com.");
    });

    it("com o Resend pronto, do e-mail da empresa; a resposta de uma conversa do Gmail, do Gmail", () => {
      conta.config = { provider: "resend", from_email: "contato@empresa.com" };
      conta.temChave = true;
      const { rerender } = render(<ComposeEmailDialog open onOpenChange={() => {}} />);
      expect(janela()).toHaveTextContent("Enviado pelo e-mail da empresa, contato@empresa.com.");
      rerender(<ComposeEmailDialog open onOpenChange={() => {}} preset={RESPOSTA} />);
      expect(janela()).toHaveTextContent("Enviado pela sua conta do Gmail, eu@empresa.com.");
    });

    it("com o Resend escolhido e sem a chave, sai do Gmail", () => {
      conta.config = { provider: "resend", from_email: "contato@empresa.com" };
      render(<ComposeEmailDialog open onOpenChange={() => {}} />);
      expect(janela()).toHaveTextContent("Enviado pela sua conta do Gmail");
    });

    it("sem saber ainda, não diz um remetente que pode estar errado", () => {
      conta.config = undefined;
      render(<ComposeEmailDialog open onOpenChange={() => {}} />);
      expect(janela()).not.toHaveTextContent("Enviado pel");
    });
  });

  describe("a resposta", () => {
    const RESPOSTA = { resposta: true, to: "ana@cliente.com", subject: "Re: Proposta", contactId: "c1", threadId: "t1" };

    it("abre preenchida, com o cursor na mensagem, e vai na mesma conversa", async () => {
      render(<ComposeEmailDialog open onOpenChange={() => {}} preset={RESPOSTA} />);
      expect(screen.getByRole("heading", { name: "Responder" })).toBeInTheDocument();
      expect(screen.getByLabelText("Mensagem")).toHaveFocus();
      fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "Combinado" } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
      await waitFor(() => expect(enviar.mutateAsync).toHaveBeenCalledWith({
        to: "ana@cliente.com", subject: "Re: Proposta", body_html: "Combinado", contact_id: "c1", thread_id: "t1",
      }));
    });

    it("escolher um modelo não troca o assunto, que é o que mantém a conversa", () => {
      render(<ComposeEmailDialog open onOpenChange={() => {}} preset={RESPOSTA} />);
      fireEvent.change(screen.getByRole("combobox", { name: "Modelo" }), { target: { value: "m1" } });
      expect(screen.getByLabelText("Assunto")).toHaveValue("Re: Proposta");
      expect(screen.getByLabelText("Mensagem")).toHaveValue("<p>Oi</p>");
    });

    it("trocou o destinatário: o e-mail não entra no histórico do contato anterior", async () => {
      render(<ComposeEmailDialog open onOpenChange={() => {}} preset={RESPOSTA} />);
      fireEvent.change(screen.getByLabelText("Para"), { target: { value: "bia@cliente.com" } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
      await waitFor(() => expect(enviar.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ to: "bia@cliente.com", contact_id: null })));
    });
  });

  it("sem destinatário ou assunto, avisa e não envia", () => {
    render(<ComposeEmailDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(toast.error).toHaveBeenCalledWith("Informe o destinatário e o assunto.");
    expect(enviar.mutateAsync).not.toHaveBeenCalled();
  });

  it("erro ao enviar avisa e a janela fica aberta", async () => {
    enviar.mutateAsync = vi.fn().mockRejectedValue(new Error("Gmail recusou"));
    const fechar = vi.fn();
    render(<ComposeEmailDialog open onOpenChange={fechar} aoEnviar={vi.fn()} />);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Gmail recusou"));
    expect(fechar).not.toHaveBeenCalled();
  });

  it("enquanto envia, o Enviar gira e não envia de novo", () => {
    enviar.isPending = true;
    render(<ComposeEmailDialog open onOpenChange={() => {}} />);
    preencher();
    const botao = screen.getByTestId("compose-enviar");
    expect(botao).toHaveAttribute("aria-busy", "true");
    fireEvent.click(botao);
    expect(enviar.mutateAsync).not.toHaveBeenCalled();
  });
});
