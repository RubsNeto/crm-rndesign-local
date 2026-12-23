import { describe, expect, it } from "vitest";
import { dataOuErro, lerData, prazoEmDias } from "../../supabase/functions/_shared/data.ts";
import { NAO_ENTENDI } from "../../supabase/functions/_shared/valor.ts";

/** A data que vem de fora (planilha, outro CRM, webhook e API). A tela mostra no horário de Brasília. */
const lida = (instante: string, dia: string) => ({ instante, dia });

describe("lerData", () => {
  it.each<[string, string, string]>([
    // Os casos do defeito: a hora era lida como a de Londres, e a data pura, como a meia-noite de lá.
    ["18/11/2026 14:30", "2026-11-18T17:30:00.000Z", "2026-11-18"],
    ["2026-11-18", "2026-11-18T15:00:00.000Z", "2026-11-18"],
    ["18/11/2026", "2026-11-18T15:00:00.000Z", "2026-11-18"],
    // Depois das 21h de Brasília já é outro dia em Londres: o dia continua o de Brasília.
    ["18/11/2026 22:30", "2026-11-19T01:30:00.000Z", "2026-11-18"],
    ["18/11/2026 00:00", "2026-11-18T03:00:00.000Z", "2026-11-18"],
    ["2026-11-18 14:30:15", "2026-11-18T17:30:15.000Z", "2026-11-18"],
    ["2026-11-18T14:30", "2026-11-18T17:30:00.000Z", "2026-11-18"],
  ])("%s", (texto, instante, dia) => {
    expect(lerData(texto)).toEqual(lida(instante, dia));
  });

  it.each<[string, string]>([
    ["  18/11/2026  ", "2026-11-18"],
    ["1/2/2026", "2026-02-01"],
    ["18-11-2026", "2026-11-18"],
    ["18.11.2026", "2026-11-18"],
    ["18/11/26", "2026-11-18"],
    ["18/11/85", "1985-11-18"],
    ["2026/11/18", "2026-11-18"],
    ["18-nov-26", "2026-11-18"],
    ["18/nov/2026", "2026-11-18"],
    ["18 de novembro de 2026", "2026-11-18"],
    ["18 de nov. de 2026", "2026-11-18"],
    ["1º de março de 2026", "2026-03-01"],
    ["Nov 18, 2026", "2026-11-18"],
    ["18 Dec 2026", "2026-12-18"],
    ["qua., 18 de nov. de 2026", "2026-11-18"],
    ["quarta-feira, 18/11/2026", "2026-11-18"],
    // O que vem depois da data e não é hora fica de fora, como antes.
    ["18/11/2026 (previsto)", "2026-11-18"],
    ["29/02/2028", "2028-02-29"],
  ])("sem hora, meio-dia de Brasília: %s", (texto, dia) => {
    expect(lerData(texto)).toEqual(lida(`${dia}T15:00:00.000Z`, dia));
  });

  it.each<[string, string]>([
    ["18/11/2026, 14:30:00", "17:30:00"],
    ["18/11/2026 às 14:30", "17:30:00"],
    ["18/11/2026 - 14:30", "17:30:00"],
    ["18/11/2026 14h30", "17:30:00"],
    ["18/11/2026 14h", "17:00:00"],
    ["18/11/2026 9:05", "12:05:00"],
    ["Nov 18, 2026 2:30 PM", "17:30:00"],
    ["18/11/2026 12:15 am", "03:15:00"],
    ["18/11/2026 12:15 PM", "15:15:00"],
    // Um intervalo: "-10:00" não é fuso aqui.
    ["18/11/2026 09:00-10:00", "12:00:00"],
  ])("a hora sem fuso é a de Brasília: %s", (texto, hora) => {
    expect(lerData(texto)).toEqual(lida(`2026-11-18T${hora}.000Z`, "2026-11-18"));
  });

  it.each<[string, string, string]>([
    ["2026-11-18T14:30:00Z", "2026-11-18T14:30:00.000Z", "2026-11-18"],
    ["2026-11-18T14:30:00.678Z", "2026-11-18T14:30:00.678Z", "2026-11-18"],
    ["2026-11-18T14:30:00-03:00", "2026-11-18T17:30:00.000Z", "2026-11-18"],
    // Salesforce e os sistemas em Ruby.
    ["2026-11-18T14:30:00.000+0000", "2026-11-18T14:30:00.000Z", "2026-11-18"],
    ["2026-11-18 14:30:00 -0300", "2026-11-18T17:30:00.000Z", "2026-11-18"],
    ["2026-11-18 14:30:00 UTC", "2026-11-18T14:30:00.000Z", "2026-11-18"],
    ["Wed, 18 Nov 2026 14:30:00 GMT", "2026-11-18T14:30:00.000Z", "2026-11-18"],
    ["Wed Nov 18 2026 14:30:00 GMT-0300 (Horário Padrão de Brasília)", "2026-11-18T17:30:00.000Z", "2026-11-18"],
    ["2026-11-18T14:30:00+05:30", "2026-11-18T09:00:00.000Z", "2026-11-18"],
    // 01:30 em Londres ainda é a véspera em Brasília.
    ["2026-11-19T01:30:00Z", "2026-11-19T01:30:00.000Z", "2026-11-18"],
    // Meia-noite em ponto é a data sem hora que passou por outro sistema: o dia é o escrito.
    ["2026-11-19T00:00:00.000Z", "2026-11-19T00:00:00.000Z", "2026-11-19"],
  ])("o fuso escrito vale: %s", (texto, instante, dia) => {
    expect(lerData(texto)).toEqual(lida(instante, dia));
  });

  it.each([
    "31/02/2026", "29/02/2026", "31/11/2026", "11/18/2026", "2026-13-01", "2026-02-30", "00/11/2026", "18/00/2026",
    "18/11/202", "18/11/20266", "18/11/0026", "18/11/2026 25:00", "18/11/2026 14:75",
  ])("a data que não existe não vira outra: %s", (texto) => {
    expect(lerData(texto)).toBe(NAO_ENTENDI);
  });

  it.each(["amanhã", "a combinar", "Rua 7", "46344", "2026", "nov/2026", "11/2026", "18 nov 14:30", "maio", "x".repeat(200), 1763476200000, true, {}])(
    "o que não é data: %s", (bruto) => {
      expect(lerData(bruto)).toBe(NAO_ENTENDI);
    });

  it.each([null, undefined, "", "   ", "0000-00-00", "0000-00-00 00:00:00", "00/00/0000", "00/00/00", "00/01/1900", "30/12/1899"])(
    "sem data: %s", (bruto) => {
      expect(lerData(bruto)).toBeNull();
    });
});

describe("dataOuErro", () => {
  const recusar = (frase: string) => new Error(frase);

  it("devolve a data, ou nada", () => {
    expect(dataOuErro("18/11/2026", recusar)?.dia).toBe("2026-11-18");
    expect(dataOuErro("", recusar)).toBeNull();
  });

  it("recusa com o que veio e o jeito de escrever", () => {
    expect(() => dataOuErro(" 31/02/2026 ", recusar))
      .toThrow('Não entendi a data "31/02/2026". Confira se ela existe e escreva como 18/11/2026.');
    expect(() => dataOuErro("palavra ".repeat(20), recusar)).toThrow(/^Não entendi a data "(palavra ){5}…"\./);
    expect(() => dataOuErro({ dia: 18 }, recusar)).toThrow('Não entendi a data "{"dia":18}".');
  });
});

describe("prazoEmDias", () => {
  // 23h30 do dia 22 em Brasília já é dia 23 em Londres.
  const agora = Date.parse("2026-12-23T02:30:00Z");

  it.each([["0", "2026-12-22T15:00:00.000Z"], ["1", "2026-12-23T15:00:00.000Z"], ["10", "2027-01-01T15:00:00.000Z"]])(
    "%s dia(s): o dia é o de Brasília, ao meio-dia", (dias, prazo) => {
      expect(prazoEmDias(dias, agora)).toBe(prazo);
    });

  it.each([[undefined], [""], [" "], ["amanhã"], ["-1"], ["1.5"], ["9999"], [3]])("%s: sem prazo", (dias) => {
    expect(prazoEmDias(dias, agora)).toBeNull();
  });
});
