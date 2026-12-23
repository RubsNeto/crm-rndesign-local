import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ErrorBoundary } from "./ErrorBoundary";
import { esquecerTelaAberta, marcarTelaAberta } from "@/lib/staleChunk";

function Quebra(): never {
  throw new Error("Cannot read properties of undefined (reading 'map')");
}

describe("ErrorBoundary", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it("diz o que aconteceu e o que fazer, sem a mensagem crua da exceção na tela", () => {
    render(
      <ErrorBoundary moduleName="Contatos">
        <Quebra />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "Algo deu errado em Contatos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tentar novamente/ })).toBeInTheDocument();
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument();
    // o detalhe técnico fica no console
    expect(log).toHaveBeenCalledWith("[ErrorBoundary]", expect.any(Error), expect.anything());
  });
});

describe("ErrorBoundary, quando o arquivo da tela não baixa", () => {
  const recarregar = vi.fn();
  const original = window.location;

  function NaoBaixou(): never {
    throw new Error("Failed to fetch dynamically imported module: /assets/InboxPage-a1b2.js");
  }

  beforeEach(() => {
    recarregar.mockClear();
    sessionStorage.clear();
    esquecerTelaAberta();
    vi.spyOn(console, "error").mockImplementation(() => {});
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, reload: recarregar } });
  });
  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: original });
    esquecerTelaAberta();
    vi.restoreAllMocks();
  });

  it("na primeira tela, recarrega sozinho", () => {
    render(<ErrorBoundary moduleName="E-mail"><NaoBaixou /></ErrorBoundary>);
    expect(recarregar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("com o CRM já aberto, avisa no lugar da tela e quem recarrega é a pessoa", () => {
    marcarTelaAberta();
    render(<ErrorBoundary moduleName="E-mail"><NaoBaixou /></ErrorBoundary>);
    expect(recarregar).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Esta tela não abriu" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recarregar a página" }));
    expect(recarregar).toHaveBeenCalledTimes(1);
  });
});
