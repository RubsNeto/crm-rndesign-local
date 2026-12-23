import { describe, expect, it } from "vitest";
import { marcarNaLista } from "./selecao";

const TELA = ["a", "b", "c", "d", "e"];
const marcar = (antes: string[], id: string, desde: string | null = null) => [...marcarNaLista(new Set(antes), TELA, id, desde)].sort();

describe("marcarNaLista", () => {
  it("marca e desmarca um", () => {
    expect(marcar([], "b")).toEqual(["b"]);
    expect(marcar(["a", "b"], "b")).toEqual(["a"]);
  });

  it("com o Shift, todos entre o último clicado e este, para baixo e para cima", () => {
    expect(marcar(["b"], "d", "b")).toEqual(["b", "c", "d"]);
    expect(marcar(["d"], "a", "d")).toEqual(["a", "b", "c", "d"]);
  });

  it("com o Shift sobre um marcado, a faixa desmarca", () => {
    expect(marcar(["a", "b", "c", "d"], "c", "b")).toEqual(["a", "d"]);
  });

  it("o último clicado já saiu da lista: muda só este", () => {
    expect(marcar([], "c", "sumiu")).toEqual(["c"]);
  });

  it("não mexe no conjunto que recebeu", () => {
    const antes = new Set(["a"]);
    marcarNaLista(antes, TELA, "b");
    expect([...antes]).toEqual(["a"]);
  });
});
