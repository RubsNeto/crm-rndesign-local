import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CartaoConta, ICONE_DO_CAMPO, type TrocaDeTela } from "./CartaoConta";

// O cartão de conta do Subido, conferido em qualquer edição.
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "subido" }));

function montar(troca?: TrocaDeTela) {
  return render(
    <CartaoConta idTitulo="t" sobretitulo="Entrar" titulo="Entre na sua conta" subtitulo="Use o seu e-mail." troca={troca}>
      <form data-testid="formulario" />
    </CartaoConta>,
  );
}

describe("CartaoConta no Subido", () => {
  it("a marca, a linha acima do título e o ponto, que é só desenho", () => {
    const { container } = montar();
    expect(screen.getByTestId("auth-marca")).toBeInTheDocument();
    const titulo = screen.getByRole("heading", { level: 1, name: "Entre na sua conta" });
    expect(titulo.textContent).toBe("Entre na sua conta.");
    const linha = within(container).getByText("Entrar");
    expect(linha.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Sem troca (Redefinir senha, Confira seu e-mail), nem abas nem frase no pé.
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("Entrar e Criar conta são abas acima do formulário: a da tela está escolhida, e só a outra troca", () => {
    const aoTrocar = vi.fn();
    montar({ ativa: "entrar", aoTrocar, travada: false });
    const abas = within(screen.getByRole("tablist", { name: "Entrar ou criar conta" })).getAllByRole("tab");
    expect(abas.map((a) => [a.textContent, a.getAttribute("aria-selected")])).toEqual([["Entrar", "true"], ["Criar conta", "false"]]);
    expect(abas[0].compareDocumentPosition(screen.getByTestId("formulario")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(abas[0]);
    expect(aoTrocar).not.toHaveBeenCalled();
    fireEvent.click(abas[1]);
    expect(aoTrocar).toHaveBeenCalledTimes(1);
    // As abas tomam o lugar da frase do pé.
    expect(screen.queryByText(/Ainda não tem conta/)).not.toBeInTheDocument();
  });

  it("enquanto a conta entra, as abas ficam travadas", () => {
    const { unmount } = montar({ ativa: "entrar", travada: true });
    expect(screen.getByRole("tablist")).toHaveAttribute("inert");
    unmount();
    montar({ ativa: "entrar", travada: false });
    expect(screen.getByRole("tablist")).not.toHaveAttribute("inert");
  });

  it("cada campo de conta tem o seu ícone", () => {
    expect(Object.keys(ICONE_DO_CAMPO)).toEqual(["nome", "email", "senha"]);
  });
});
