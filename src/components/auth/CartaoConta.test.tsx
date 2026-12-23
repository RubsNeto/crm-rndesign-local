import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CartaoConta, ICONE_DO_CAMPO } from "./CartaoConta";

// O cartão de conta da Viver de IA, conferido em qualquer edição (o do Subido: CartaoConta.subido.test.tsx).
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "via" }));

describe("CartaoConta na Viver de IA", () => {
  it("a troca de tela é a frase no pé, depois do formulário; sem abas, sem linha acima do título e sem ícone nos campos", () => {
    const { container } = render(
      <CartaoConta
        idTitulo="t"
        sobretitulo="Primeiro acesso"
        titulo="Crie sua conta"
        subtitulo="Leva um minuto."
        troca={{ ativa: "criar", travada: false }}
      >
        <form data-testid="formulario" />
      </CartaoConta>,
    );
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.queryByText("Primeiro acesso")).not.toBeInTheDocument();
    expect(container.querySelector("h1")?.textContent).toBe("Crie sua conta");
    const trocar = screen.getByRole("button", { name: "Entrar" });
    expect(trocar.closest("p")).toHaveTextContent("Já tem conta? Entrar");
    expect(screen.getByTestId("formulario").compareDocumentPosition(trocar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ICONE_DO_CAMPO).toEqual({});
  });
});
