import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { Conversation } from "@/hooks/useConversations";
import { entrarComo } from "@/test/alcanceDeTeste";
import { porNaEquipe } from "@/test/equipeDeTeste";
import { TransferDialog } from "./TransferDialog";

/** Transferir: só a conversa, a conversa com o cliente ou a volta para a fila. */

const { passar } = vi.hoisted(() => ({ passar: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));
vi.mock("@/hooks/useConversations", () => ({ usePassarConversa: () => ({ mutateAsync: passar, isPending: false }) }));

const conversa = (dono: string | null, assigned_to: string | null = "u1") =>
  ({ id: "k1", assigned_to, contact: { id: "c1", first_name: "Ana", last_name: null, avatar_url: null, owner_id: dono } }) as
    Pick<Conversation, "id" | "assigned_to" | "contact">;

const quem = () => screen.getByRole("combobox", { name: "Quem atende" });
const levarCliente = () => screen.queryByRole("checkbox", { name: /Passar o cliente também/ });
const escolher = (id: string) => fireEvent.change(quem(), { target: { value: id } });
const transferir = () => act(async () => void fireEvent.click(screen.getByTestId("transfer-confirmar")));

beforeEach(() => {
  entrarComo("vendedor");
  porNaEquipe({ id: "u1", full_name: "Rui" }, { id: "u2", full_name: "Lia", manager_id: "g1" }, { id: "g1", full_name: "Gil", crm_role: "gerente" });
  passar.mockReset().mockResolvedValue(undefined);
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("TransferDialog", () => {
  it("quem já atende não aparece na lista", () => {
    render(<TransferDialog conversation={conversa("u1")} onOpenChange={vi.fn()} />);
    expect(within(quem()).getAllByRole("option").map((o) => o.textContent)).toEqual(["Fila da equipe", "Gil", "Lia"]);
  });

  it("transferir passa só a conversa: o cliente continua com o dono", async () => {
    const fechar = vi.fn();
    render(<TransferDialog conversation={conversa("u1")} onOpenChange={fechar} />);
    escolher("u2");
    expect(levarCliente()).not.toBeChecked();
    await transferir();
    expect(passar).toHaveBeenCalledWith({ conversationId: "k1", para: "u2", comOCliente: false });
    expect(toast.success).toHaveBeenCalledWith("Conversa com Lia.");
    expect(fechar).toHaveBeenCalledWith(false);
  });

  it("marcando, o cliente vai junto", async () => {
    render(<TransferDialog conversation={conversa("u1")} onOpenChange={vi.fn()} />);
    escolher("u2");
    fireEvent.click(levarCliente()!);
    await transferir();
    expect(passar).toHaveBeenCalledWith({ conversationId: "k1", para: "u2", comOCliente: true });
  });

  it("na fila, vai sem ninguém", async () => {
    render(<TransferDialog conversation={conversa("u1")} onOpenChange={vi.fn()} />);
    expect(levarCliente()).toBeNull();
    await transferir();
    expect(passar).toHaveBeenCalledWith({ conversationId: "k1", para: null, comOCliente: false });
    expect(toast.success).toHaveBeenCalledWith("Conversa devolvida à fila.");
  });

  it("o vendedor não oferece passar o cliente de um colega", () => {
    render(<TransferDialog conversation={conversa("u2")} onOpenChange={vi.fn()} />);
    escolher("g1");
    expect(levarCliente()).toBeNull();
  });

  it("o gerente passa o cliente de quem é do time dele; o administrador, o de qualquer um", () => {
    entrarComo("gerente", "g1");
    const { unmount } = render(<TransferDialog conversation={conversa("u2", "g1")} onOpenChange={vi.fn()} />);
    escolher("u1");
    expect(levarCliente()).toBeInTheDocument();
    unmount();

    entrarComo("admin", "a1");
    render(<TransferDialog conversation={conversa("u1", null)} onOpenChange={vi.fn()} />);
    escolher("u2");
    expect(levarCliente()).toBeInTheDocument();
  });

  it("cliente sem dono já fica com quem atender, e o que já é da pessoa não precisa ir: sem a opção", () => {
    const { unmount } = render(<TransferDialog conversation={conversa(null)} onOpenChange={vi.fn()} />);
    escolher("u2");
    expect(levarCliente()).toBeNull();
    unmount();
    entrarComo("admin", "a1");
    render(<TransferDialog conversation={conversa("u2")} onOpenChange={vi.fn()} />);
    escolher("u2");
    expect(levarCliente()).toBeNull();
  });

  it("abrir outra conversa começa do zero", () => {
    const { rerender } = render(<TransferDialog conversation={conversa("u1")} onOpenChange={vi.fn()} />);
    escolher("u2");
    fireEvent.click(levarCliente()!);
    rerender(<TransferDialog conversation={{ ...conversa("u1"), id: "k2" }} onOpenChange={vi.fn()} />);
    expect(quem()).toHaveValue("__queue__");
    escolher("u2");
    expect(levarCliente()).not.toBeChecked();
  });

  it("o erro do banco aparece e a janela fica aberta", async () => {
    passar.mockRejectedValue(new Error("Não achei essa conversa na sua carteira."));
    const fechar = vi.fn();
    render(<TransferDialog conversation={conversa("u1")} onOpenChange={fechar} />);
    await transferir();
    expect(toast.error).toHaveBeenCalledWith("Não achei essa conversa na sua carteira.");
    expect(fechar).not.toHaveBeenCalled();
  });
});
