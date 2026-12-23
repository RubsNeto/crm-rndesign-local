import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LETRAS, LUGAR_DAS_LETRAS, TRACO_PEQUENO } from "./desenho";
import { Simbolo, desenhoDoSimbolo } from "./Simbolo";

// O ícone do kit oficial da marca, a fonte do VIA.
const iconeDoKit = readFileSync(resolve(__dirname, "../../../../public/brand/icon.svg"), "utf8");

/** As formas da marca no símbolo. O que o símbolo faz com elas está em Simbolo.test.tsx. */
describe("o desenho da Viver de IA no símbolo", () => {
  it("o VIA é o do kit oficial, sem mudar um número", () => {
    const doKit = [...iconeDoKit.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    expect(doKit).toHaveLength(3);
    expect(LETRAS).toEqual(doKit);
  });

  it("fica no meio do quadrado, com 68% da largura (o protótipo aprovado)", () => {
    const [tx, ty, k] = (LUGAR_DAS_LETRAS.match(/-?[\d.]+/g) ?? []).map(Number);
    // A caixa do VIA no kit: 107,083 x 57,064.
    const centroX = tx + (k * 107.083) / 2;
    const centroY = ty + (k * 57.064) / 2;
    expect(Math.abs(centroX - 50)).toBeLessThan(0.5);
    expect(Math.abs(centroY - 50)).toBeLessThan(0.6);
    expect((k * 107.083) / 100).toBeCloseTo(0.68, 2);
  });

  it("de 40 px para cima é o VIA; abaixo, o V (com folga para o lado medido na tela)", () => {
    for (const [tamanho, desenho] of [
      [20, "traco"],
      [28, "traco"],
      [36, "traco"],
      [37.9, "traco"],
      // O avatar de 40 px medido no meio de uma escala de entrada.
      [39.4, "letras"],
      [40, "letras"],
      [52, "letras"],
      [96, "letras"],
      [144, "letras"],
    ] as const) {
      expect(desenhoDoSimbolo(tamanho), `${tamanho} px`).toBe(desenho);
      const { container, unmount } = render(<Simbolo tamanho={tamanho} />);
      expect(container.firstElementChild).toHaveAttribute("data-desenho", desenho);
      const letras = container.querySelector("[data-marca='letras']");
      if (desenho === "traco") {
        expect(letras?.tagName).toBe("path");
        expect(letras).toHaveAttribute("d", TRACO_PEQUENO?.d);
        const corre = container.querySelector("[data-marca='corre']");
        expect(corre).toHaveAttribute("d", TRACO_PEQUENO?.d);
        expect(corre).toHaveAttribute("pathLength", "100");
        expect(container.querySelector("clipPath")).toBeNull();
      } else {
        expect(letras?.tagName).toBe("g");
      }
      unmount();
    }
  });

  it.each([
    [20, "12"],
    [28, "11"],
    [36, "10"],
  ])("o V tem traço mais grosso nos tamanhos pequenos (%i px → %s)", (tamanho, espessura) => {
    const { container } = render(<Simbolo tamanho={tamanho} />);
    expect(container.querySelector("[data-marca='letras']")).toHaveAttribute("stroke-width", espessura);
  });
});
