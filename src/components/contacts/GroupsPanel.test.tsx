import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GroupsPanel } from "./GroupsPanel";

/** A pontuação nos grupos: o nome na tela é "Pontuação", nunca "Score". */

const { contagem } = vi.hoisted(() => ({ contagem: { atual: undefined as Map<string, number> | undefined } }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useTags", () => ({ useTags: () => ({ data: [], isLoading: false }) }));
vi.mock("@/hooks/useContactGroups", async (original) => ({
  ...(await original<typeof import("@/hooks/useContactGroups")>()),
  useContactGroups: () => ({
    data: [{ id: "g1", name: "Quentes", type: "dynamic", criteria: { minScore: 50 }, created_at: null }],
    isLoading: false,
  }),
  useContagemDosGrupos: () => ({ data: contagem.atual }),
  useCreateGroup: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteGroup: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe("GroupsPanel: a pontuação", () => {
  it("o critério do grupo diz \"pontuação a partir de 50\"", () => {
    render(<GroupsPanel novoAberto={false} aoMudarNovo={vi.fn()} />);
    const grupo = screen.getByTestId("group-row");
    expect(grupo).toHaveTextContent("pontuação a partir de 50");
    expect(grupo).not.toHaveTextContent(/score/i);
  });

  it("a janela do grupo novo pede a \"Pontuação mínima\" (no grupo dinâmico)", () => {
    render(<GroupsPanel novoAberto aoMudarNovo={vi.fn()} />);
    const janela = screen.getByRole("dialog");
    const campo = within(janela).getByLabelText("Pontuação mínima");
    fireEvent.change(campo, { target: { value: "50" } });
    expect(campo).toHaveValue(50);
    expect(janela).not.toHaveTextContent(/score/i);
  });
});

describe("GroupsPanel: quantos contatos tem o grupo", () => {
  it("a contagem vem do servidor, sobre a base inteira, com o ponto de milhar", () => {
    contagem.atual = new Map([["g1", 12345]]);
    render(<GroupsPanel novoAberto={false} aoMudarNovo={vi.fn()} />);
    expect(screen.getByTestId("group-row")).toHaveTextContent("12.345 contatos");
  });

  it("enquanto a contagem não chega, nada de \"0 contatos\"", () => {
    contagem.atual = undefined;
    render(<GroupsPanel novoAberto={false} aoMudarNovo={vi.fn()} />);
    expect(screen.getByTestId("group-row")).not.toHaveTextContent(/\d contatos/);
  });
});
