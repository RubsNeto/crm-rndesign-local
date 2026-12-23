import { describe, expect, it } from "vitest";
import { moedaDe, somarNaMoeda, textoDosTotais, type SomaPorMoeda } from "./moedas";

describe("moedaDe", () => {
  it("o código em três letras, em maiúsculas; o que não é código vale real", () => {
    expect(moedaDe("USD")).toBe("USD");
    expect(moedaDe(" eur ")).toBe("EUR");
    for (const vazio of [null, undefined, "", "R$", "real", 12]) expect(moedaDe(vazio)).toBe("BRL");
  });
});

describe("somarNaMoeda", () => {
  it("cada moeda tem a própria soma, em centavos, e a de antes não muda", () => {
    const antes: SomaPorMoeda = { total: 0.1 };
    const real = somarNaMoeda(antes, 0.2, "BRL");
    expect(real).toEqual({ total: 0.3 });
    const comDolar = somarNaMoeda(somarNaMoeda(real, 100, "USD"), 50.5, "USD");
    expect(comDolar).toEqual({ total: 0.3, outras: { USD: 150.5 } });
    expect(antes).toEqual({ total: 0.1 });
    expect(real).toEqual({ total: 0.3 });
  });

  it("tirar tudo dá 0, e não -0", () => {
    const zerada = somarNaMoeda({ total: 0.3, outras: { USD: 0.3 } }, -0.30000000000000004, "BRL");
    expect(Object.is(zerada.total, 0)).toBe(true);
    expect(Object.is(somarNaMoeda(zerada, -0.3, "USD").outras!.USD, 0)).toBe(true);
  });
});

describe("textoDosTotais", () => {
  // O Intl usa espaço não separável depois do símbolo.
  const texto = (soma: SomaPorMoeda) => textoDosTotais(soma).replace(/\u00a0/g, " ");

  it("só real: como sempre", () => {
    expect(texto({ total: 12500 })).toBe("R$ 12.500,00");
    expect(texto({ total: 0 })).toBe("R$ 0,00");
  });

  it("com outra moeda, as duas somas aparecem, o real primeiro", () => {
    expect(texto({ total: 12500, outras: { USD: 300, EUR: 10 } })).toBe("R$ 12.500,00 + € 10,00 + US$ 300,00");
  });

  it("sem nada em real, só as outras; a moeda que zerou sai", () => {
    expect(texto({ total: 0, outras: { USD: 300 } })).toBe("US$ 300,00");
    expect(texto({ total: 0, outras: { USD: 0 } })).toBe("R$ 0,00");
  });
});
