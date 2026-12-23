// De onde sai o valor de cada {{1}}, {{2}} do modelo aprovado (_shared/variaveisDoModelo.ts).
import { describe, expect, it } from "vitest";
import {
  FONTES_DA_VARIAVEL, lerVariaveis, rotuloDaFonte, valoresDasVariaveis, variaveisDaAbordagem, variaveisDoTexto,
} from "../../supabase/functions/_shared/variaveisDoModelo";
import { valoresDaPessoa } from "../../supabase/functions/_shared/textoComVariaveis";
import { motivoDasVariaveis, previaDoModelo, variaveisIniciais, variaveisPara } from "./variaveisDoModelo";

const ana = valoresDaPessoa({ first_name: "Ana", last_name: "Souza", empresa: "  Acme   do\nSul " });

describe("lerVariaveis", () => {
  it("sem nada gravado é uma lista vazia", () => {
    expect([lerVariaveis(null), lerVariaveis(undefined), lerVariaveis([])]).toEqual([[], [], []]);
  });
  it("lê na ordem, e valor que não é texto vira vazio", () => {
    expect(lerVariaveis([{ fonte: "nome", valor: "cliente" }, { fonte: "fixo", valor: 7 }])).toEqual([
      { fonte: "nome", valor: "cliente" }, { fonte: "fixo", valor: "" },
    ]);
  });
  // Pular uma posição mandaria o dado errado para o cliente.
  it.each([
    ["fonte que não existe", [{ fonte: "nome" }, { fonte: "cpf" }]],
    ["item que não é objeto", [{ fonte: "nome" }, null]],
    ["não é lista", { 0: { fonte: "nome" } }],
    ["mais de 20", Array.from({ length: 21 }, () => ({ fonte: "nome" }))],
  ])("%s: recusa tudo", (_caso, bruto) => {
    expect(lerVariaveis(bruto)).toBeNull();
  });
});

describe("valoresDasVariaveis", () => {
  it("na ordem do modelo e numa linha só, como a Meta exige", () => {
    expect(valoresDasVariaveis([{ fonte: "empresa", valor: "" }, { fonte: "nome", valor: "" }, { fonte: "fixo", valor: " 10% \n off " }], ana))
      .toEqual({ valores: ["Acme do Sul", "Ana", "10% off"], falta: null });
  });
  it("sem o dado vai a reserva; sem as duas coisas, diz o que falta", () => {
    expect(valoresDasVariaveis([{ fonte: "email", valor: "seu e-mail" }], ana)).toEqual({ valores: ["seu e-mail"], falta: null });
    expect(valoresDasVariaveis([{ fonte: "nome", valor: "" }, { fonte: "email", valor: "  " }], ana).falta).toBe("e-mail");
    expect(valoresDasVariaveis([{ fonte: "fixo", valor: "" }], ana).falta).toBe("texto fixo");
  });
  it("corta no limite da Meta", () => {
    expect(valoresDasVariaveis([{ fonte: "fixo", valor: "a".repeat(2000) }], ana).valores[0]).toHaveLength(1024);
  });
});

describe("variaveisPara", () => {
  it("o modelo mudou de tamanho: as gravadas ficam, a nova nasce e a que sobrou sai", () => {
    const gravadas = [{ fonte: "empresa" as const, valor: "sua empresa" }, { fonte: "agente" as const, valor: "" }];
    expect(variaveisPara("Olá {{1}}, sou {{2}}. Código {{3}}", gravadas)).toEqual([...gravadas, { fonte: "fixo", valor: "" }]);
    expect(variaveisPara("Olá {{1}}", gravadas)).toEqual([gravadas[0]]);
    expect(variaveisPara("Olá", gravadas)).toEqual([]);
  });
});

describe("a abordagem ativa", () => {
  it("lê as variáveis gravadas; sem elas, vale o jeito antigo, com o mesmo texto no lugar do que falta", () => {
    const gravadas = [{ fonte: "telefone", valor: "" }];
    expect(variaveisDaAbordagem({ template_variables: gravadas, template_params: ["nome"] })).toEqual(gravadas);
    expect(variaveisDaAbordagem({ template_params: ["empresa", "nome"] }))
      .toEqual([{ fonte: "empresa", valor: "sua empresa" }, { fonte: "nome", valor: "cliente" }]);
    expect(variaveisDaAbordagem({})).toEqual([]);
    // Um item estranho invalida a lista: pular uma posição mandaria o dado errado.
    expect(variaveisDaAbordagem({ template_variables: [{ fonte: "cpf" }] })).toBeNull();
  });
});

describe("campanha antiga, com as variáveis escritas no texto", () => {
  it("a ordem é a do texto, e o que não existe fica sem valor", () => {
    expect(variaveisDoTexto("Oi {{ nome }}, da {{empresa}}. {{cupom}}").map((v) => v.fonte)).toEqual(["nome", "empresa", "fixo"]);
  });
});

it("toda fonte tem nome de tela e, menos o texto fixo e quem atende, sai do contato", () => {
  for (const { valor, rotulo } of FONTES_DA_VARIAVEL) {
    expect(rotuloDaFonte(valor)).toBe(rotulo);
    if (valor !== "fixo" && valor !== "agente") expect(ana, valor).toHaveProperty(valor);
  }
});

describe("na tela: escolher as variáveis de um modelo", () => {
  it("a que vem depois do cumprimento nasce como Nome; as outras a pessoa preenche", () => {
    expect(variaveisIniciais("Olá {{1}}, seu pedido {{2}} chegou.")).toEqual([{ fonte: "nome", valor: "" }, { fonte: "fixo", valor: "" }]);
    expect(variaveisIniciais("Seu cupom é {{1}}.")).toEqual([{ fonte: "fixo", valor: "" }]);
    expect(variaveisIniciais("Loja aberta.")).toEqual([]);
  });

  it("a prévia mostra o dado do contato entre colchetes e o texto fixo como foi escrito", () => {
    expect(previaDoModelo("Olá {{1}}, {{2}} e {{3}}.", [{ fonte: "nome", valor: "cliente" }, { fonte: "fixo", valor: " 10% off " }, { fonte: "fixo", valor: "" }]))
      .toBe("Olá [Nome], 10% off e {{3}}.");
  });

  it("falta só o texto fixo vazio, e diz qual; dado do contato sem reserva é escolha da pessoa", () => {
    expect(motivoDasVariaveis([{ fonte: "nome", valor: "" }, { fonte: "fixo", valor: " " }])).toBe("Escreva o texto da variável {{2}}.");
    expect(motivoDasVariaveis([{ fonte: "nome", valor: "" }])).toBeNull();
    expect(motivoDasVariaveis([])).toBeNull();
  });
});
