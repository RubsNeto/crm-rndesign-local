import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AbrirConversa } from "./AbrirConversa";

const { banco } = vi.hoisted(() => ({ banco: { conversas: undefined as { id: string }[] | undefined, de: null as string | null } }));
vi.mock("@/hooks/useConversations", () => ({
  useConversasDoContato: (id: string | null) => {
    banco.de = id;
    return { data: banco.conversas };
  },
}));

const abrir = () => render(<MemoryRouter><AbrirConversa contatoId="c1" /></MemoryRouter>);

describe("AbrirConversa", () => {
  it("leva à conversa mais recente do contato", () => {
    banco.conversas = [{ id: "nova" }, { id: "velha" }];
    abrir();
    expect(banco.de).toBe("c1");
    expect(screen.getByRole("link", { name: "Abrir conversa" })).toHaveAttribute("href", "/whatsapp?conversa=nova");
  });

  it("sem conversa, ou ainda lendo, não aparece", () => {
    banco.conversas = [];
    const { rerender } = abrir();
    expect(screen.queryByRole("link")).toBeNull();
    banco.conversas = undefined;
    rerender(<MemoryRouter><AbrirConversa contatoId="c1" /></MemoryRouter>);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
