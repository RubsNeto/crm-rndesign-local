import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { servicosFalsos } from "@/components/conexao/servicos.falso";
import { limparRascunho } from "@/components/integracoes/studio/estado";
import ConectarSistemaPage from "./ConectarSistemaPage";
import HelpPage from "./HelpPage";
import StudioIntegracaoPage from "./StudioIntegracaoPage";

// No Subido, estas telas têm o cabeçalho de toda tela no lugar da barra de topo e do título com ícone.
// Conferido em qualquer edição.
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "subido" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isAdmin: true, profile: { full_name: "Ana Souza", org_id: "org-1" } }) }));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useSetup", () => ({ useOrganization: () => ({ data: { name: "Almir Materiais" } }) }));
vi.mock("@/lib/ajuda", async (original) => {
  const ajuda = await original<typeof import("@/lib/ajuda")>();
  return { ...ajuda, useContatoDaAjuda: () => ajuda.AJUDA_VIVER_DE_IA };
});
vi.mock("@/lib/ferramentaExterna", async (original) => ({
  ...(await original<typeof import("@/lib/ferramentaExterna")>()),
  relerFerramentas: () => Promise.resolve(),
  useSistemasDaEmpresa: () => ({ linhas: [], pronto: true, semTabela: false }),
}));
// Os dois têm teste próprio; aqui só ocupam o lugar.
vi.mock("@/components/ajuda/StatusDaConta", () => ({ StatusDaConta: () => null }));
vi.mock("@/components/assistente/AssistenteCaixa", () => ({ AssistenteCaixa: () => null }));

function Onde() {
  return <output data-testid="onde">{useLocation().pathname}</output>;
}

const abrir = (rota: string, tela: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[rota]}>
        {tela}
        <Onde />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const titulo = () => screen.getByRole("heading", { level: 1 });

afterEach(() => limparRascunho());

describe("as telas sem barra de topo, no Subido", () => {
  it("Conectar o sistema: a marca, o título com o rótulo e a saída ao lado; o título da conversa vem abaixo do da tela", async () => {
    abrir("/integracoes/conectar", <ConectarSistemaPage servicos={servicosFalsos()} atraso={0} />);
    const pagina = screen.getByTestId("conectar-sistema-page");
    expect(within(pagina).getByTestId("conectar-marca").closest("main")).not.toBeNull();
    expect(titulo()).toHaveTextContent("Conectar o sistema");
    expect(screen.getByTestId("cabecalho-eyebrow")).toHaveTextContent("Integrações");
    expect(screen.getByTestId("conectar-depois").closest("header")).toBe(titulo().closest("header"));
    // A tela tem um h1 só: o título da conversa (só para o leitor de tela) desce um nível.
    expect(await screen.findByRole("heading", { level: 2, name: "Conectar o sistema da empresa" })).toBeInTheDocument();
  });

  it("Implementação: a mesma coisa, com a volta para Integrações", () => {
    abrir("/integracoes/implementacao", <StudioIntegracaoPage />);
    expect(screen.getByTestId("studio-marca")).toBeInTheDocument();
    expect(titulo()).toHaveTextContent("Implementação");
    expect(titulo()).not.toHaveClass("sr-only");
    expect(screen.getByTestId("cabecalho-eyebrow")).toHaveTextContent("Integrações");
    const voltar = screen.getByTestId("studio-voltar");
    expect(voltar.closest("header")).toBe(titulo().closest("header"));
    fireEvent.click(voltar);
    expect(screen.getByTestId("onde")).toHaveTextContent("/settings/integrations");
  });

  it("Central de ajuda: o título de toda tela, sem ícone, com a busca embaixo dele", () => {
    abrir("/help", <HelpPage />);
    expect(titulo()).toHaveTextContent("Central de ajuda");
    const cabecalho = titulo().closest("header") as HTMLElement;
    expect(within(cabecalho).getByRole("textbox", { name: "Buscar na ajuda" })).toBeInTheDocument();
    expect(titulo().parentElement?.querySelector("svg")).toBeNull();
  });
});
