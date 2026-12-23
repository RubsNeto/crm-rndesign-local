import { describe, expect, it } from "vitest";
import { bloco, lerCss } from "@/test/css";

const medida = (regra: string, forma: RegExp) => {
  const achado = forma.exec(regra);
  if (!achado) throw new Error(`sem a medida ${forma}`);
  return achado.slice(1).map(Number);
};

describe("a altura da conversa", () => {
  it("desconta o respiro da página inteiro, e a tela cabe na janela sem rolar", () => {
    const css = lerCss("components/conversa/Conversa.module.css");
    const [cima, , baixo] = medida(bloco(css, ".pagina"), /padding: (\d+)px (\d+)px (\d+)px/);
    const [desconto] = medida(bloco(css, ".painel"), /100dvh - var\(--via-barra-etapas, 4\.5rem\) - ([\d.]+)rem/);
    expect(desconto * 16).toBe(cima + baixo);
  });

  it("em conectar o sistema, desconta a barra de cima: o botão, o respiro e a linha", () => {
    const css = lerCss("components/conexao/Conexao.module.css");
    const topo = bloco(css, ".topo");
    const [respiro] = medida(topo, /padding: (\d+)px/);
    const [linha] = medida(topo, /border-bottom: (\d+)px/);
    const [botao] = medida(bloco(css, ".botao[data-variante][data-tamanho]"), /min-height: (\d+)px/);
    const [barra] = medida(bloco(css, ".pagina:has(.topo)"), /--via-barra-etapas: ([\d.]+)rem/);
    expect(barra * 16).toBe(botao + 2 * respiro + linha);
  });
});
