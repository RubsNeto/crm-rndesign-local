import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ESPESSURA_DO_MEIO, LETRAS, LUGAR_DAS_LETRAS, MEIO_DAS_LETRAS } from "./desenho";
import { ESTADOS_SIMBOLO, LetrasDaMarca, ROTULOS_SIMBOLO, Simbolo, type EstadoSimbolo } from "./Simbolo";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// O vitest não processa CSS: o módulo é lido como texto.
const css = readFileSync(resolve(__dirname, "Simbolo.module.css"), "utf8");

describe("Simbolo", () => {
  it("tem os 5 estados, cada um com o seu rótulo", () => {
    expect(ESTADOS_SIMBOLO).toEqual(["dormindo", "carregando", "check", "acordada", "fala"]);
    for (const estado of ESTADOS_SIMBOLO) {
      const { unmount } = render(<Simbolo estado={estado} />);
      const img = screen.getByRole("img", { name: ROTULOS_SIMBOLO[estado] });
      expect(img).toHaveAttribute("data-estado", estado);
      expect(img.getAttribute("aria-label")).toMatch(/^Assistente, /);
      unmount();
    }
  });

  it("usa os rótulos da assistente, sem nome próprio", () => {
    expect(ROTULOS_SIMBOLO).toEqual({
      dormindo: "Assistente, dormindo",
      carregando: "Assistente, carregando",
      check: "Assistente, tudo certo",
      acordada: "Assistente, acordada",
      fala: "Assistente, falando",
    });
  });

  it("acordada é o padrão", () => {
    render(<Simbolo />);
    expect(screen.getByRole("img", { name: "Assistente, acordada" })).toHaveAttribute("data-estado", "acordada");
  });

  it("digitando só vale no estado fala", () => {
    const { rerender } = render(<Simbolo estado="fala" digitando />);
    const img = screen.getByRole("img", { name: "Assistente, digitando" });
    expect(img).toHaveAttribute("data-digitando", "true");

    rerender(<Simbolo estado="acordada" digitando />);
    const acordada = screen.getByRole("img", { name: "Assistente, acordada" });
    expect(acordada).not.toHaveAttribute("data-digitando");
  });

  it("rótulo próprio vence o do estado; rótulo vazio cai no do estado", () => {
    const { rerender } = render(<Simbolo estado="check" rotulo="Canal conectado" />);
    expect(screen.getByRole("img", { name: "Canal conectado" })).toBeInTheDocument();
    rerender(<Simbolo estado="check" rotulo="" />);
    expect(screen.getByRole("img", { name: "Assistente, tudo certo" })).toBeInTheDocument();
  });

  it("decorativo esconde do leitor de tela", () => {
    const { container } = render(<Simbolo decorativo estado="fala" />);
    expect(screen.queryByRole("img")).toBeNull();
    const disco = container.querySelector("[data-estado='fala']");
    expect(disco).toHaveAttribute("aria-hidden", "true");
    expect(disco).not.toHaveAttribute("aria-label");
  });

  it("repassa tamanho, id e data-*", () => {
    render(<Simbolo tamanho={52} id="canto-simbolo" data-testid="simbolo" />);
    const el = screen.getByTestId("simbolo");
    expect(el).toHaveAttribute("id", "canto-simbolo");
    expect(el.style.width).toBe("52px");
    expect(el.style.height).toBe("52px");
  });
});

/* ---------- o desenho ----------
   O jsdom não aplica o CSS: o desenho é conferido pela estrutura do SVG e pelas regras
   do próprio Simbolo.module.css (lidas como texto). O visual em si é conferido em print.
   As formas de cada marca (as letras e os tamanhos delas) ficam em desenho.test.tsx. */

type Regra = { seletores: string[]; decl: Record<string, string> };

function regras(texto: string): Regra[] {
  const limpo = texto.replace(/\/\*[\s\S]*?\*\//g, "");
  const lista: Regra[] = [];
  for (const m of limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const seletores = m[1]
      .split(",")
      .map((x) => x.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    const decl: Record<string, string> = {};
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) decl[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s+/g, " ");
    }
    lista.push({ seletores, decl });
  }
  return lista;
}

const [cssNormal, cssReduzido = ""] = css.split("@media (prefers-reduced-motion: reduce)");
const NORMAL = regras(cssNormal);
const REDUZIDO = regras(cssReduzido);

function declaracoes(lista: Regra[], seletor: string): Record<string, string> {
  return Object.assign({}, ...lista.filter((r) => r.seletores.includes(seletor)).map((r) => r.decl));
}

const MARCAS = ["olho", "letras", "corre", "check", "pontos"] as const;
const ACESAS: Record<EstadoSimbolo, readonly (typeof MARCAS)[number][]> = {
  dormindo: ["olho"],
  acordada: ["letras"],
  carregando: ["letras", "corre"],
  check: ["check"],
  fala: ["pontos"],
};

describe("Simbolo: o desenho", () => {
  it("é um quadrado arredondado (30%), nunca um círculo", () => {
    expect(declaracoes(NORMAL, ".simbolo")["border-radius"]).toBe("30%");
    expect(css).not.toMatch(/border-radius:\s*50%/);
    expect(css).not.toMatch(/border-radius:\s*999/);
  });

  it("as letras: cheias, no lugar delas, e o traço do carregando recortado pela forma delas", () => {
    const { container } = render(<Simbolo tamanho={52} />);
    expect(container.firstElementChild).toHaveAttribute("data-desenho", "letras");
    const letras = container.querySelector("[data-marca='letras']");
    // Filhos diretos do SVG: é assim que o hover do botão do canto (`.marca > :not(.pontos)`) os apaga.
    const svg = container.querySelector("svg");
    expect(letras?.parentElement).toBe(svg);
    expect(container.querySelector("[data-marca='corre']")?.parentElement).toBe(svg);
    const lugar = letras?.querySelector(":scope > g");
    expect(lugar).toHaveAttribute("transform", LUGAR_DAS_LETRAS);
    expect([...(lugar?.querySelectorAll("path") ?? [])].map((p) => p.getAttribute("d"))).toEqual([...LETRAS]);
    // Cheias: nenhum traço nelas.
    expect(letras?.querySelector("[stroke-width]")).toBeNull();

    const corre = container.querySelector("[data-marca='corre']");
    expect(corre?.tagName).toBe("g");
    const traco = corre?.querySelector("path");
    expect(traco).toHaveAttribute("d", MEIO_DAS_LETRAS);
    expect(traco).toHaveAttribute("pathLength", "100");
    expect(traco).toHaveAttribute("stroke-width", String(ESPESSURA_DO_MEIO));
    expect(traco?.closest(`[transform='${LUGAR_DAS_LETRAS}']`)).not.toBeNull();
    const url = traco?.parentElement?.getAttribute("clip-path");
    const id = url?.match(/^url\(#([\w-]+)\)$/)?.[1];
    expect(id).toBeTruthy();
    const recorte = container.querySelector(`clipPath[id='${id}']`);
    expect([...(recorte?.querySelectorAll("path") ?? [])].map((p) => p.getAttribute("d"))).toEqual([...LETRAS]);
  });

  it("o traço que escreve é um caminho só (o tracejado não recomeça a cada letra)", () => {
    expect(MEIO_DAS_LETRAS.match(/M/g)).toHaveLength(1);
  });

  it("cada símbolo tem o seu recorte (o voo e o destino ficam na tela juntos)", () => {
    const { container } = render(
      <>
        <Simbolo tamanho={96} estado="carregando" />
        <Simbolo tamanho={96} estado="carregando" />
      </>,
    );
    const ids = [...container.querySelectorAll("clipPath")].map((c) => c.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    for (const svg of container.querySelectorAll("svg")) {
      const id = svg.querySelector("clipPath")?.id;
      expect(svg.querySelector("[clip-path]")).toHaveAttribute("clip-path", `url(#${id})`);
    }
  });

  it("LetrasDaMarca: as letras cheias no lugar delas, para outros quadrados de 100", () => {
    const { container } = render(
      <svg viewBox="0 0 100 100">
        <LetrasDaMarca data-testid="letras" transform="scale(2)" />
      </svg>,
    );
    const g = container.querySelector("[data-testid='letras']");
    // O lugar é sempre o da marca, mesmo com outro `transform`.
    expect(g).toHaveAttribute("transform", LUGAR_DAS_LETRAS);
    expect([...(g?.querySelectorAll("path") ?? [])].map((p) => p.getAttribute("d"))).toEqual([...LETRAS]);
  });

  it("desenha o olho fechado, o check e os três pontos", () => {
    const { container } = render(<Simbolo tamanho={52} />);
    const marca = (m: string) => container.querySelector(`[data-marca='${m}']`);
    expect(container.querySelector("svg")).toHaveAttribute("viewBox", "0 0 100 100");
    expect(marca("olho")).toHaveAttribute("d", "M33 55Q50 67 67 55");
    expect(marca("check")).toHaveAttribute("d", "M29 52L44 67L71 35");
    expect(marca("check")).toHaveAttribute("pathLength", "100");
    const pontos = [...(marca("pontos")?.querySelectorAll("circle") ?? [])].map((c) => [
      c.getAttribute("cx"),
      c.getAttribute("cy"),
      c.getAttribute("r"),
    ]);
    expect(pontos).toEqual([
      ["31", "52", "7"],
      ["50", "52", "7"],
      ["69", "52", "7"],
    ]);
    expect(container.querySelectorAll("circle")).toHaveLength(3);
  });

  it.each(ESTADOS_SIMBOLO)("estado %s acende só a marca dele", (estado) => {
    const { container } = render(<Simbolo estado={estado} />);
    expect(container.firstElementChild).toHaveAttribute("data-estado", estado);
    for (const m of MARCAS) {
      const d = declaracoes(NORMAL, `.simbolo[data-estado='${estado}'] .${m}`);
      if (ACESAS[estado].includes(m)) expect(d.opacity, `${estado} .${m}`).toBe("1");
      else expect(d.opacity, `${estado} .${m}`).toBeUndefined();
    }
    // Sem estado, todas as marcas ficam apagadas.
    for (const m of MARCAS) expect(declaracoes(NORMAL, `.${m}`).opacity ?? "0").toBe("0");
  });

  it("cores: navy acordada, cinza dormindo com o olho no token do sono, desenhos no ciano da marca", () => {
    expect(declaracoes(NORMAL, ".simbolo").background).toBe("var(--via-tinta)");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='dormindo']").background).toBe("var(--via-linha-forte)");
    expect(declaracoes(NORMAL, ".olho").stroke).toBe("var(--via-simbolo-sono)");
    for (const m of ["letras", "corre", "check"]) expect(declaracoes(NORMAL, `.${m}`).stroke).toBe("var(--via-ciano)");
    expect(declaracoes(NORMAL, ".pontos").fill).toBe("var(--via-ciano)");
    // As letras são cheias, sem traço.
    const letras = declaracoes(NORMAL, ".simbolo[data-desenho='letras'] .letras");
    expect(letras.fill).toBe("var(--via-ciano)");
    expect(letras.stroke).toBe("none");
  });

  it("carregando: o desenho vira trilho a 22% (cheio ou de um traço só)", () => {
    const trilho = declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .letras");
    expect(trilho["stroke-opacity"]).toBe("0.22");
    expect(trilho["fill-opacity"]).toBe("0.22");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .corre").opacity).toBe("1");
    // A troca de estado cruza o trilho também nas letras cheias.
    expect(declaracoes(NORMAL, ".letras").transition).toMatch(/fill-opacity 0\.28s/);
  });

  it("carregando no desenho pequeno: um trecho de 34 corre por ele em 1,3 s", () => {
    expect(declaracoes(NORMAL, ".corre")["stroke-dasharray"]).toBe("34 66");
    expect(declaracoes(NORMAL, ".simbolo[data-desenho='traco'][data-estado='carregando'] .corre").animation).toMatch(
      /^corre 1\.3s var\(--via-ease-travessia\) infinite$/,
    );
    // O trecho que corre não anima nas letras.
    expect(declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .corre").animation).toBeUndefined();
  });

  it("carregando nas letras: acesas, apagam, se escrevem e ficam prontas, em laço de 2,2 s", () => {
    expect(declaracoes(NORMAL, ".desenho")["stroke-dasharray"]).toBe("100 101");
    // Parado, o traço cobre as letras inteiras: o laço começa igual ao acordada.
    expect(declaracoes(NORMAL, ".desenho")["stroke-dashoffset"]).toBe("0");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .desenho").animation).toBe(
      "desenha 2.2s cubic-bezier(0.45, 0.05, 0.35, 1) infinite",
    );
    const bloco = cssNormal.match(/@keyframes desenha \{([\s\S]*?)\n\}/)?.[1] ?? "";
    const passo = (p: string) => declaracoes(regras(bloco), p);
    const quadro = (p: string) => [passo(p)["stroke-dashoffset"], passo(p).opacity];
    expect(quadro("0%")).toEqual(["0", "1"]); // aceso, como o acordada
    expect(quadro("18%")).toEqual(["0", "0"]); // apagou
    expect(quadro("18.5%")).toEqual(["100", "0"]); // voltou ao começo, ainda apagado
    expect(quadro("19%")).toEqual(["100", "1"]); // nada desenhado: reacender não aparece
    expect(quadro("78%")).toEqual(["0", "1"]); // escrito
    expect(quadro("100%")).toEqual(["0", "1"]); // fica pronto até o laço recomeçar
  });

  it("saindo do carregando (menos para o acordada), o traço congela onde estava, sem piscar as letras inteiras", () => {
    const laco = declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .desenho").animation;
    for (const estado of ["check", "dormindo", "fala"]) {
      // O mesmo laço, parado: trocar só o play-state não reinicia a animação.
      expect(declaracoes(NORMAL, `.simbolo[data-estado='${estado}'] .desenho`).animation, estado).toBe(`${laco} paused`);
    }
    // No acordada não há laço: o traço volta a cobrir as letras (o mesmo desenho do acordada).
    expect(declaracoes(NORMAL, ".simbolo[data-estado='acordada'] .desenho").animation).toBeUndefined();
  });

  it("acordada ↔ carregando: só opacidade, sem um segundo desenho mudando de tamanho por cima", () => {
    // Apagado no acordada, o traço já fica do tamanho das letras (os outros estados encolhem os dois juntos).
    expect(declaracoes(NORMAL, ".simbolo[data-desenho='letras'][data-estado='acordada'] .corre").scale).toBe("1");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='carregando'] .corre").scale).toBe("1");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='acordada'] .letras").scale).toBe("1");
  });

  it("check: o traço se desenha de 100 a 0 com um pulso curto", () => {
    expect(declaracoes(NORMAL, ".check")["stroke-dashoffset"]).toBe("100");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='check'] .check")["stroke-dashoffset"]).toBe("0");
    expect(declaracoes(NORMAL, ".simbolo[data-estado='check']").animation).toMatch(/^pulso /);
  });

  it("digitando: os três pontos pulam em sequência (0, 0,14 e 0,28 s)", () => {
    const base = ".simbolo[data-estado='fala'][data-digitando] .pontos circle";
    expect(declaracoes(NORMAL, base).animation).toMatch(/^pula 1\.1s /);
    expect(declaracoes(NORMAL, `${base}:nth-child(2)`)["animation-delay"]).toBe("0.14s");
    expect(declaracoes(NORMAL, `${base}:nth-child(3)`)["animation-delay"]).toBe("0.28s");
  });

  it("movimento reduzido: sem laço nem transição; carregando mostra o desenho inteiro", () => {
    const tudo = declaracoes(REDUZIDO, ".simbolo *");
    expect(tudo.animation).toBe("none !important");
    expect(tudo.transition).toBe("none !important");
    expect(declaracoes(REDUZIDO, ".simbolo").animation).toBe("none !important");
    const trilho = declaracoes(REDUZIDO, ".simbolo[data-estado='carregando'] .letras");
    expect(trilho["stroke-opacity"]).toBe("1");
    expect(trilho["fill-opacity"]).toBe("1");
    expect(declaracoes(REDUZIDO, ".simbolo[data-estado='carregando'] .corre").opacity).toBe("0");
  });

  it("sem `transform` na raiz (o voo centra com `translate`)", () => {
    expect(declaracoes(NORMAL, ".simbolo").transform).toBeUndefined();
    expect(cssNormal).not.toMatch(/@keyframes pulso[^}]*transform/);
  });

  it.each([40, 44, 52, 144])("as letras não engrossam (%i px): cheias, como no logo; o check fica com 10", (tamanho) => {
    const { container } = render(<Simbolo tamanho={tamanho} />);
    expect(container.querySelector("[data-marca='letras'] [stroke-width]")).toBeNull();
    expect(container.querySelector("[data-marca='check']")).toHaveAttribute("stroke-width", "10");
  });
});

