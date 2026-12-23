import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FimDaLista } from "./FimDaLista";

/** O navegador avisa quando o fim da lista chega perto da tela: aqui, o teste avisa. */
let chegar: (perto: boolean) => void = () => {};
const ligados = vi.fn();
const desligar = vi.fn();

beforeEach(() => {
  ligados.mockClear();
  desligar.mockClear();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(avisar: (e: { isIntersecting: boolean }[]) => void) {
      chegar = (perto) => act(() => avisar([{ isIntersecting: perto }]));
    }
    observe = ligados;
    disconnect = desligar;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("FimDaLista", () => {
  it("pede a próxima página sozinha quando o fim chega perto da tela", () => {
    const aoPedir = vi.fn();
    render(<FimDaLista temMais carregando={false} aoPedir={aoPedir} />);
    chegar(false);
    expect(aoPedir).not.toHaveBeenCalled();
    chegar(true);
    expect(aoPedir).toHaveBeenCalledTimes(1);
  });

  it("o botão faz o mesmo para quem usa o teclado", () => {
    const aoPedir = vi.fn();
    render(<FimDaLista temMais carregando={false} aoPedir={aoPedir} />);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar mais" }));
    expect(aoPedir).toHaveBeenCalledTimes(1);
  });

  it("sem mais nada, some", () => {
    render(<FimDaLista temMais={false} carregando={false} aoPedir={vi.fn()} />);
    expect(screen.queryByTestId("fim-da-lista")).toBeNull();
  });

  it("não pede de novo enquanto carrega nem insiste sozinha depois de falhar", () => {
    const { rerender } = render(<FimDaLista temMais carregando aoPedir={vi.fn()} />);
    expect(ligados).not.toHaveBeenCalled();
    const aoPedir = vi.fn();
    rerender(<FimDaLista temMais carregando={false} falhou aoPedir={aoPedir} />);
    expect(ligados).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(aoPedir).toHaveBeenCalledTimes(1);
  });

  it("para de observar quando sai da tela", () => {
    const { unmount } = render(<FimDaLista temMais carregando={false} aoPedir={vi.fn()} />);
    unmount();
    expect(desligar).toHaveBeenCalled();
  });
});
