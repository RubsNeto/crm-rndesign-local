import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBuscaNoEndereco } from "./useBuscaNoEndereco";
import { PAUSA_DA_BUSCA_MS } from "./useTextoComPausa";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function abrir(inicio = "") {
  const gravar = vi.fn();
  const r = renderHook(({ noEndereco }) => useBuscaNoEndereco(noEndereco, gravar), { initialProps: { noEndereco: inicio } });
  return { ...r, gravar, digitar: (texto: string) => act(() => r.result.current.setTexto(texto)) };
}
const passar = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe("useBuscaNoEndereco", () => {
  it("abre com a busca que está no endereço, sem gravar de novo", () => {
    const { result, gravar } = abrir("ana");
    expect(result.current.texto).toBe("ana");
    expect(result.current.parado).toBe("ana");
    passar(PAUSA_DA_BUSCA_MS * 2);
    expect(gravar).not.toHaveBeenCalled();
  });

  it("o campo muda na hora, e o endereço uma vez só, depois da pausa", () => {
    const { result, gravar, digitar } = abrir();
    for (const texto of ["a", "an", "ana"]) {
      digitar(texto);
      expect(result.current.texto).toBe(texto);
      passar(PAUSA_DA_BUSCA_MS - 1);
    }
    expect(gravar).not.toHaveBeenCalled();
    passar(1);
    expect(gravar.mock.calls).toEqual([["ana"]]);
  });

  it("limpar o campo tira a busca do endereço na hora", () => {
    const { gravar, digitar } = abrir("ana");
    digitar("");
    expect(gravar.mock.calls).toEqual([[""]]);
  });

  it("espaço sobrando não vai para o endereço nem conta como mudança", () => {
    const { result, gravar, digitar } = abrir("ana");
    digitar("ana ");
    passar(PAUSA_DA_BUSCA_MS);
    expect(gravar).not.toHaveBeenCalled();
    // O espaço continua no campo: a pessoa pode estar no meio de "ana souza".
    expect(result.current.texto).toBe("ana ");
    digitar("ana souza ");
    passar(PAUSA_DA_BUSCA_MS);
    expect(gravar.mock.calls).toEqual([["ana souza"]]);
  });

  it("o endereço que muda por fora (o menu, o \"voltar\") leva o campo junto, sem gravar por cima", () => {
    const { result, rerender, gravar } = abrir("ana");
    rerender({ noEndereco: "bia" });
    expect(result.current.texto).toBe("bia");
    passar(PAUSA_DA_BUSCA_MS);
    rerender({ noEndereco: "" });
    expect(result.current.texto).toBe("");
    passar(PAUSA_DA_BUSCA_MS);
    expect(gravar).not.toHaveBeenCalled();
  });

  it("o endereço que só confirma o que foi gravado não mexe no que está sendo digitado", () => {
    const { result, rerender, gravar, digitar } = abrir();
    digitar("ana");
    passar(PAUSA_DA_BUSCA_MS);
    expect(gravar.mock.calls).toEqual([["ana"]]);
    digitar("ana s");
    rerender({ noEndereco: "ana" });
    expect(result.current.texto).toBe("ana s");
  });
});
