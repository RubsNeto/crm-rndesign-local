import { describe, expect, it } from "vitest";
import { fraseNaoEntendi, lerMoeda, moedaOuErro, valorOuErro } from "../../supabase/functions/_shared/valor.ts";
import { formatCurrency } from "./format";
import {
  MSG_VALOR_NAO_ENTENDIDO, MSG_VALOR_NEGATIVO, NAO_ENTENDI, conferirValor, lerValor, moedaDe, valorNoCampo,
} from "./valor";

describe("lerValor", () => {
  it.each<[unknown, number]>([
    // O caso do defeito: o ponto do milhar virava decimal, e R$ 1.500 era salvo por R$ 1,50.
    ["1.500", 1500],
    ["1.500,50", 1500.5],
    ["1500,5", 1500.5],
    // E o contrário: na planilha, o ponto decimal sumia e o valor ficava 100 vezes maior.
    ["1500.50", 1500.5],
    ["1,500.50", 1500.5],
    ["R$ 1.500", 1500],
    ["R$1.500,00", 1500],
    // Espaço que não quebra, como o Excel e o "R$" formatado do navegador escrevem.
    ["R$\u00a01.234,56", 1234.56],
    ["1.234.567,89", 1234567.89],
    ["1.500.000", 1500000],
    ["1,500,000", 1500000],
    ["1 500,50", 1500.5],
    ["1500", 1500],
    ["0", 0],
    ["0,5", 0.5],
    ["0.500", 0.5],
    ["0,500", 0.5],
    ["1.5", 1.5],
    ["12.50", 12.5],
    ["1234.567", 1234.567],
    [",50", 0.5],
    ["1500,", 1500],
    ["1.500,", 1500],
    ["1500 reais", 1500],
    ["BRL 1500.00", 1500],
    ["US$ 1,500.00", 1500],
    ["-1.500", -1500],
    ["-R$ 10,00", -10],
    ["R$ -10,00", -10],
    ["\u221210", -10],
  ])("%j vale %d", (texto, numero) => {
    expect(lerValor(texto)).toBe(numero);
  });

  it("número de JSON passa como está", () => {
    expect(lerValor(1500)).toBe(1500);
    expect(lerValor(1.5)).toBe(1.5);
    expect(lerValor(150.125)).toBe(150.125);
    expect(lerValor(0)).toBe(0);
    expect(lerValor(-3)).toBe(-3);
  });

  it.each([null, undefined, "", "   ", "-", "R$ -", "R$ \u2013"])("%j é sem valor", (vazio) => {
    expect(lerValor(vazio)).toBeNull();
  });

  it.each([
    "abc", "mil e quinhentos", "10%", "12 parcelas", "R$", "1.500.50", "1,5,0", "1..5", "1.50.000", "01.500", "15 00",
    "1500 1500", "--10", "-R$ -10", "1.500,50 por mês", "Infinity", "1e3", "0x10",
    Number.NaN, Number.POSITIVE_INFINITY, {}, [], [10], true,
  ])("%j não é valor: nunca vira 0 nem vazio", (texto) => {
    expect(lerValor(texto)).toBe(NAO_ENTENDI);
  });

  it("\"1,500\" deixa dúvida entre mil e quinhentos e um e meio: não chuta", () => {
    expect(lerValor("1,500")).toBe(NAO_ENTENDI);
    expect(lerValor("R$ 12,345")).toBe(NAO_ENTENDI);
    // Com quatro algarismos antes, a vírgula só pode ser decimal.
    expect(lerValor("1500,500")).toBe(1500.5);
  });

  it("texto enorme é recusado na hora", () => {
    const antes = Date.now();
    expect(lerValor(`1${" ".repeat(200_000)}x`)).toBe(NAO_ENTENDI);
    expect(lerValor("9".repeat(61))).toBe(NAO_ENTENDI);
    expect(Date.now() - antes).toBeLessThan(200);
  });
});

describe("valorOuErro: o valor que veio de fora da tela", () => {
  const recusar = (frase: string) => new RangeError(frase);

  it("devolve o número, e null sem valor", () => {
    expect(valorOuErro("1.500,50", recusar)).toBe(1500.5);
    expect(valorOuErro(undefined, recusar)).toBeNull();
  });

  it("não entendeu: o erro é o de quem chama, com o texto que veio", () => {
    expect(() => valorOuErro("mil", recusar)).toThrow(RangeError);
    expect(() => valorOuErro("mil", recusar)).toThrow('Não entendi o valor "mil". Escreva só o número, como 1.500,50.');
  });

  it("a frase corta texto comprido e mostra o que não é texto", () => {
    expect(fraseNaoEntendi("x".repeat(80))).toBe(`Não entendi o valor "${"x".repeat(40)}…". Escreva só o número, como 1.500,50.`);
    expect(fraseNaoEntendi({ total: 10 })).toBe('Não entendi o valor "{"total":10}". Escreva só o número, como 1.500,50.');
  });
});

describe("valorNoCampo", () => {
  it("dinheiro com os centavos; quantidade sem", () => {
    expect(valorNoCampo(1500)).toBe("1.500,00");
    expect(valorNoCampo(1500.5)).toBe("1.500,50");
    expect(valorNoCampo("1500.5")).toBe("1.500,50");
    expect(valorNoCampo(0)).toBe("0,00");
    expect(valorNoCampo(1500, false)).toBe("1.500");
    expect(valorNoCampo(1.5, false)).toBe("1,5");
  });

  it("sem valor, vazio", () => {
    for (const vazio of [null, undefined, ""]) expect(valorNoCampo(vazio)).toBe("");
  });

  it("o que escreve, lê de volta igual (abrir e salvar não muda o valor)", () => {
    for (const n of [0, 0.5, 0.125, 1.5, 12.34, 999.999, 1500, 1500.125, 1234567.89, 150.125]) {
      expect(lerValor(valorNoCampo(n)), `${n}`).toBe(n);
      expect(lerValor(valorNoCampo(n, false)), `${n} sem centavos`).toBe(n);
    }
  });
});

describe("conferirValor", () => {
  it("vazio não é erro", () => {
    expect(conferirValor("")).toEqual({ numero: null, erro: null });
    expect(conferirValor("  ")).toEqual({ numero: null, erro: null });
  });

  it("o que não dá para entender e o negativo não passam", () => {
    expect(conferirValor("abc")).toEqual({ numero: null, erro: MSG_VALOR_NAO_ENTENDIDO });
    expect(conferirValor("-10")).toEqual({ numero: null, erro: MSG_VALOR_NEGATIVO });
    expect(conferirValor("1.500")).toEqual({ numero: 1500, erro: null });
  });
});

describe("a moeda", () => {
  it.each([
    ["BRL", "BRL"], [" usd ", "USD"], ["R$", "BRL"], ["Reais", "BRL"], ["US$", "USD"], ["Dólar", "USD"], ["€", "EUR"], ["ars", "ARS"],
  ])("%s é %s", (escrita, codigo) => {
    expect(lerMoeda(escrita)).toBe(codigo);
    expect(moedaDe(escrita)).toBe(codigo);
  });

  it("sem moeda é sem moeda, e o que não se sabe não vira real calado", () => {
    for (const vazio of [null, undefined, "", " - ", "0"]) expect(lerMoeda(vazio)).toBeNull();
    for (const ruim of ["pesos mexicanos", "constructor", "BR"]) expect(lerMoeda(ruim)).toBe(NAO_ENTENDI);
    expect(moedaOuErro("", (f) => new Error(f))).toBeNull();
    expect(() => moedaOuErro(" pesos ", (f) => new Error(f))).toThrow('Não entendi a moeda "pesos". Escreva o código, como BRL ou USD.');
  });

  it("o negócio que já foi gravado com \"R$\" ou outro texto na moeda não derruba a tela", () => {
    const texto = (moeda: string | null) => formatCurrency(1500, moeda).replace(/\u00a0/g, " ");
    for (const moeda of ["R$", "real", "pesos", "", null]) expect(texto(moeda)).toBe("R$ 1.500,00");
    expect(texto("USD")).toBe("US$ 1.500,00");
  });
});
