import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContatoParaConferir } from "@/hooks/useContacts";
import { DuplicatesDialog } from "./DuplicatesDialog";

const { base, conferir } = vi.hoisted(() => ({
  base: { data: undefined as ContatoParaConferir[] | undefined, isError: false },
  conferir: vi.fn(),
}));

vi.mock("@/components/contacts/MergeContactsDialog", () => ({ MergeContactsDialog: () => null }));
vi.mock("@/hooks/useContacts", async (original) => ({
  ...(await original<typeof import("@/hooks/useContacts")>()),
  useContatosParaConferir: (ligado: boolean) => {
    conferir(ligado);
    return base;
  },
}));

const contato = (id: string, parcial: Partial<ContatoParaConferir>): ContatoParaConferir =>
  ({
    id, first_name: null, last_name: null, email: null, phone: null, whatsapp_phone: null,
    title: null, status: "lead", company_id: null, source: null, lead_score: 0,
    created_at: "2026-11-12T15:00:00Z", ...parcial,
  }) as unknown as ContatoParaConferir;

beforeEach(() => {
  base.data = undefined;
  base.isError = false;
  conferir.mockClear();
});

describe("DuplicatesDialog", () => {
  it("contato sem nome aparece como na lista: o e-mail ou \"Sem nome\"", () => {
    base.data = [
      contato("c1", { phone: "11999990000", email: "ana@x.com" }),
      contato("c2", { phone: "11999990000" }),
    ];
    render(<DuplicatesDialog open onOpenChange={vi.fn()} />);
    const par = screen.getByTestId("duplicate-pair");
    expect(par).toHaveTextContent("ana@x.com · Sem nome");
    expect(par).not.toHaveTextContent("(sem nome)");
  });

  it("só lê a base com a janela aberta", () => {
    const { rerender } = render(<DuplicatesDialog open={false} onOpenChange={vi.fn()} />);
    expect(conferir).toHaveBeenLastCalledWith(false);
    rerender(<DuplicatesDialog open onOpenChange={vi.fn()} />);
    expect(conferir).toHaveBeenLastCalledWith(true);
  });

  it("enquanto confere, não diz que não há duplicata; se a leitura falha, diz", () => {
    const { rerender } = render(<DuplicatesDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Conferindo os contatos…");

    base.isError = true;
    rerender(<DuplicatesDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Não deu para conferir agora. Feche e tente de novo.");

    base.isError = false;
    base.data = [contato("c1", { email: "ana@x.com" })];
    rerender(<DuplicatesDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Nenhuma duplicata encontrada.");
  });
});
