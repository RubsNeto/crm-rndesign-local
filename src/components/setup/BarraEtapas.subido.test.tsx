import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bloco, lerCss } from "@/test/css";
import { CANAL as EDICAO } from "../../../supabase/functions/_shared/marca.ts";
import { BarraEtapas } from "./BarraEtapas";
import { MolduraOnboarding } from "./MolduraOnboarding";
import type { Fase } from "./fase";

// O primeiro acesso do Subido, conferido em qualquer edição: as etapas num painel ao lado do conteúdo.
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "subido" }));
vi.mock("@/hooks/useImportacaoEmSegundoPlano", () => ({
  useImportacaoEmSegundoPlano: () => ({ estado: { fase: "parada" }, iniciar: () => false, limpar: () => {}, rodandoAqui: new Set() }),
}));

describe("o painel do primeiro acesso", () => {
  it("leva a marca, a promessa, as etapas e as ações", () => {
    render(<BarraEtapas fase="modelo" onDepois={() => {}} onVoltar={() => {}} />);
    const painel = screen.getByTestId("setup-barra");
    expect(within(painel).getByTestId("setup-marca")).toBeInTheDocument();
    expect(painel).toHaveTextContent("Seu CRM pronto para vender");
    expect(painel).toHaveTextContent("Dá para parar e voltar quando quiser.");
    expect(within(painel).getByRole("navigation", { name: "Etapas do onboarding" })).toBeInTheDocument();
    expect(within(painel).getByTestId("setup-barra-contador")).toHaveTextContent("Passo 3 de 7");
    expect(within(painel).getByTestId("setup-voltar")).toBeInTheDocument();
    expect(within(painel).getByTestId("setup-depois")).toBeInTheDocument();
  });

  it.each<[Fase | null, number]>([
    [null, 13],
    ["despertar", 13],
    ["conversa", 25],
    ["modelo", 38],
    ["preparando", 88],
  ])("diz o quanto está pronto, à vista e para o leitor de tela (%s: %i%%)", (fase, pct) => {
    render(<BarraEtapas fase={fase} onDepois={() => {}} />);
    expect(screen.getByTestId("setup-barra-pronto")).toHaveTextContent(`${pct}%`);
    const barra = screen.getByRole("progressbar", { name: "Configuração do CRM" });
    expect(barra).toHaveAttribute("aria-valuenow", String(pct));
    expect(barra).toHaveAttribute("aria-valuetext", `${pct}% pronto`);
  });

  it("a tela cheia sem etapas (a volta do login do Zernio) usa a mesma moldura: o painel antes, o resultado no main", () => {
    render(
      <MolduraOnboarding titulo="Conectar o WhatsApp" descricao="Falta pouco." testId="moldura">
        <p>resultado</p>
      </MolduraOnboarding>,
    );
    const pagina = screen.getByTestId("moldura");
    expect(pagina).toHaveAttribute("data-identidade", "via");
    const painel = screen.getByRole("banner");
    expect(painel).toHaveTextContent("Conectar o WhatsApp");
    expect(painel).toHaveTextContent("Falta pouco.");
    const conteudo = screen.getByRole("main");
    expect(within(conteudo).getByText("resultado")).toBeInTheDocument();
    expect(painel.compareDocumentPosition(conteudo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// As folhas são de cada edição: aqui, as do Subido.
describe.runIf(EDICAO === "subido")("as folhas do painel (CSS)", () => {
  const partes = (caminho: string) => {
    const css = lerCss(caminho);
    // O último `@media` de 1024 é o do painel; o primeiro só zera a altura da faixa.
    const largo = css.lastIndexOf("@media (min-width: 1024px)");
    expect(largo).toBeGreaterThan(0);
    return { faixa: css.slice(0, largo), largo: css.slice(largo) };
  };

  it("de 1024 para cima, o painel navy fica preso à esquerda; abaixo, é uma faixa que rola com a tela", () => {
    const { faixa, largo } = partes("components/setup/BarraEtapas.module.css");
    expect(faixa).not.toMatch(/position:\s*(sticky|fixed)/);
    expect(bloco(largo, ".barra")).toMatch(/position: sticky;/);
    expect(bloco(largo, ".barra")).toMatch(/background: linear-gradient\(165deg, var\(--via-navy-deep\)/);
  });

  it("o conteúdo fica ao lado do painel, com 40 px de respiro, e a página não rola de lado", () => {
    const { faixa, largo } = partes("components/setup/Setup.module.css");
    expect(bloco(faixa, ".pagina")).toMatch(/overflow-x: clip;/);
    expect(bloco(largo, ".pagina")).toMatch(/grid-template-columns: var\(--via-painel-onboarding\) minmax\(0, 1fr\);/);
    expect(bloco(largo, ".palco")).toMatch(/padding-inline: 40px;/);
  });
});
