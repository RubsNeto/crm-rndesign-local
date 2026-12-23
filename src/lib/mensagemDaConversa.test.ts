// O formato único da mensagem no CRM (_shared/mensagemDaConversa.ts).
import { describe, expect, it } from "vitest";
import { dataEmSegundos, horaDaMensagem, mensagemComArquivo, mensagemDeTexto } from "../../supabase/functions/_shared/mensagemDaConversa";

describe("horaDaMensagem", () => {
  const chegou = new Date("2026-12-21T12:00:00.500Z");
  it("no dia a dia é a da chegada, que tem milésimos e mantém a ordem da rajada", () => {
    expect(horaDaMensagem(new Date("2026-12-21T12:00:00Z"), chegou)).toBe(chegou);
    expect(horaDaMensagem(null, chegou)).toBe(chegou);
  });
  it("atrasou mais de um minuto (servidor fora do ar): vale a do provedor", () => {
    const antes = new Date("2026-12-21T11:30:00Z");
    expect(horaDaMensagem(antes, chegou)).toBe(antes);
  });
  it("relógio do provedor adiantado não põe a mensagem no futuro", () => {
    expect(horaDaMensagem(new Date("2026-12-21T13:00:00Z"), chegou)).toBe(chegou);
  });
});

it("dataEmSegundos lê número, texto e o formato { low } do WhatsApp", () => {
  const data = new Date(1_700_000_000_000);
  expect([dataEmSegundos(1_700_000_000), dataEmSegundos("1700000000"), dataEmSegundos({ low: 1_700_000_000 })]).toEqual([data, data, data]);
  expect([dataEmSegundos(0), dataEmSegundos("x"), dataEmSegundos(null)]).toEqual([null, null, null]);
});

it("a prévia cabe na lista, e o texto fica inteiro", () => {
  const longo = "a".repeat(300);
  expect(mensagemDeTexto(longo)).toMatchObject({ texto: longo, previa: "a".repeat(120) });
  expect(mensagemComArquivo("image", { legenda: longo }).previa).toHaveLength(120);
});
