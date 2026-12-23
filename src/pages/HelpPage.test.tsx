import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SO_ADMINISTRADOR_FAZ } from "@/lib/acesso";
import { PROBLEMAS } from "@/lib/ajuda/problemas";
import HelpPage from "./HelpPage";

/**
 * A Central de ajuda para cada papel: quem é da equipe não encontra link que acaba em
 * "Acesso restrito", nem na página, nem nos problemas (os guias estão em
 * GuiaDetalhe.test.tsx); no lugar do link, lê que aquilo é com um administrador. Quem
 * administra continua com todos os links.
 */

const auth = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
// Os dois têm teste próprio; aqui só ocupam o lugar.
vi.mock("@/components/ajuda/StatusDaConta", () => ({ StatusDaConta: () => <div data-testid="status" /> }));
vi.mock("@/components/assistente/AssistenteCaixa", () => ({ AssistenteCaixa: () => <div data-testid="caixa" /> }));

// A lista é escrita à mão de propósito: o teste não pergunta à regra que ele confere.
const DA_EQUIPE = ["/settings", "/settings/perfil", "/settings/notifications", "/settings/agenda"];
const deAdministrador = (raiz: ParentNode) =>
  Array.from(raiz.querySelectorAll<HTMLAnchorElement>('a[href^="/settings"]'))
    .map((a) => a.getAttribute("href")!)
    .filter((href) => !DA_EQUIPE.includes(href.split(/[?#]/)[0]));

const abrir = (busca = "") =>
  render(
    <MemoryRouter initialEntries={[`/help${busca}`]}>
      <HelpPage />
    </MemoryRouter>,
  );

/** Abre cada problema da lista e devolve o que apareceu em cada um. */
function abrirProblemas() {
  // Pelo texto: achar pelo papel calcula o nome de todos os botões da página, a cada problema.
  const botoes = Array.from(document.querySelectorAll("button"));
  return PROBLEMAS.map((p) => {
    const gatilho = botoes.find((b) => b.textContent?.trim() === p.sintoma)!;
    fireEvent.click(gatilho);
    const aberto = document.getElementById(gatilho.getAttribute("aria-controls")!)!;
    return { p, links: deAdministrador(aberto), texto: aberto.textContent ?? "" };
  });
}

beforeEach(() => {
  auth.isAdmin = true;
});

describe("Central de ajuda: quem é da equipe", () => {
  beforeEach(() => {
    auth.isAdmin = false;
  });

  it("a página não tem link de tela de administrador, e o rodapé não manda refazer o onboarding", () => {
    abrir();
    expect(screen.getByTestId("ajuda-como-funciona")).toBeInTheDocument();
    expect(deAdministrador(document.body)).toEqual([]);
    expect(screen.queryByText(/refaça o onboarding/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ir para Primeiros passos" })).not.toBeInTheDocument();
  });

  it("o guia aberto pelo endereço segue o papel da pessoa", () => {
    abrir("?guia=usuarios");
    const guia = screen.getByTestId("ajuda-guia");
    expect(deAdministrador(guia)).toEqual([]);
    expect(guia).toHaveTextContent(SO_ADMINISTRADOR_FAZ);
  });

  it("nenhum problema leva ao que a pessoa não abre", () => {
    abrir();
    const abertos = abrirProblemas();
    for (const { p, links } of abertos) expect(links, p.id).toEqual([]);
    const comAviso = abertos.filter((a) => a.texto.includes(SO_ADMINISTRADOR_FAZ)).map((a) => a.p.id);
    expect(comAviso).toContain("nao-vejo-aba");
    // O que a pessoa abre continua com o link.
    const contatos = abertos.find((a) => a.p.link.to === "/contacts")!;
    expect(contatos.texto).toContain(contatos.p.link.rotulo);
    expect(contatos.texto).not.toContain(SO_ADMINISTRADOR_FAZ);
  });

  it("o resultado da busca segue a mesma regra", () => {
    abrir();
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar na ajuda" }), { target: { value: "configurações" } });
    expect(screen.getByTestId("ajuda-resultados")).toBeInTheDocument();
    const gatilho = screen.getByRole("button", { name: PROBLEMAS.find((p) => p.id === "nao-vejo-aba")!.sintoma });
    fireEvent.click(gatilho);
    expect(deAdministrador(document.body)).toEqual([]);
    expect(document.getElementById(gatilho.getAttribute("aria-controls")!)).toHaveTextContent(SO_ADMINISTRADOR_FAZ);
  });
});

describe("Central de ajuda: quem administra", () => {
  it("continua com os links de Configurações na página e nos problemas", () => {
    abrir();
    expect(deAdministrador(document.body).length).toBeGreaterThan(1);
    expect(screen.getByRole("link", { name: "Ir para Primeiros passos" })).toHaveAttribute("href", "/settings/inicio");
    for (const { p, texto } of abrirProblemas()) expect(texto, p.id).toContain(p.link.rotulo);
    expect(screen.queryByText(SO_ADMINISTRADOR_FAZ)).not.toBeInTheDocument();
  });
});
