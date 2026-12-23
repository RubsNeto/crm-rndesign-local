import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CabecalhoDaTela } from "./CabecalhoDaTela";
import { EyebrowDaTela } from "./eyebrowDaTela";

describe("CabecalhoDaTela", () => {
  it("o título é o h1 da tela, com o resumo ao lado, as ações à direita e as ferramentas embaixo", () => {
    render(
      <CabecalhoDaTela titulo="Contatos" resumo="12 contatos" acoes={<button type="button">Novo contato</button>}>
        <input aria-label="Buscar" />
      </CabecalhoDaTela>,
    );
    const cabecalho = screen.getByRole("banner");
    expect(within(cabecalho).getByRole("heading", { level: 1, name: "Contatos" })).toBeInTheDocument();
    expect(within(cabecalho).getByText("12 contatos")).toBeInTheDocument();
    expect(within(cabecalho).getByRole("button", { name: "Novo contato" })).toBeInTheDocument();
    expect(within(cabecalho).getByRole("textbox", { name: "Buscar" })).toBeInTheDocument();
  });

  it("o título leva o testid pedido, para a e2e achar o nome da ficha", () => {
    render(<CabecalhoDaTela titulo="Ana Souza" testIdTitulo="contact-detail-nome" />);
    expect(screen.getByTestId("contact-detail-nome")).toHaveTextContent("Ana Souza");
    expect(screen.getByTestId("contact-detail-nome").tagName).toBe("H1");
  });

  it("sem ferramentas, não sobra linha vazia", () => {
    const { container } = render(<CabecalhoDaTela titulo="Dashboard" />);
    const header = container.querySelector("header") as HTMLElement;
    expect(header.children).toHaveLength(1);
  });

  it("entra na coreografia da tela: a linha do título primeiro, as ferramentas depois", () => {
    const { container } = render(
      <CabecalhoDaTela titulo="Dashboard">
        <span>filtros</span>
      </CabecalhoDaTela>,
    );
    const blocos = container.querySelectorAll("[data-entrada]");
    expect(blocos).toHaveLength(2);
    expect((blocos[0] as HTMLElement).style.getPropertyValue("--via-ordem")).toBe("0");
    expect((blocos[1] as HTMLElement).style.getPropertyValue("--via-ordem")).toBe("1");
  });

  it("o rótulo que a casca diz fica acima do título, e não é outro título", () => {
    render(
      <EyebrowDaTela.Provider value="Vendas">
        <CabecalhoDaTela titulo="Contatos" />
      </EyebrowDaTela.Provider>,
    );
    const rotulo = screen.getByTestId("cabecalho-eyebrow");
    expect(rotulo).toHaveTextContent("Vendas");
    const titulo = screen.getByRole("heading", { level: 1, name: "Contatos" });
    expect(rotulo.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("a prop ganha da casca, e null tira o rótulo", () => {
    const { rerender } = render(<CabecalhoDaTela titulo="Ficha" eyebrow="Atendimento" />, {
      wrapper: ({ children }) => <EyebrowDaTela.Provider value="Vendas">{children}</EyebrowDaTela.Provider>,
    });
    expect(screen.getByTestId("cabecalho-eyebrow")).toHaveTextContent("Atendimento");
    rerender(<CabecalhoDaTela titulo="Ficha" eyebrow={null} />);
    expect(screen.queryByTestId("cabecalho-eyebrow")).not.toBeInTheDocument();
  });

  it("sem a casca e sem a prop, só o título (é assim na Viver de IA)", () => {
    render(<CabecalhoDaTela titulo="Dashboard" />);
    expect(screen.queryByTestId("cabecalho-eyebrow")).not.toBeInTheDocument();
  });
});
