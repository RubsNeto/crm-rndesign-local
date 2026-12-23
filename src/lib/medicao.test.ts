import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const via = vi.hoisted(() => ({ informarBackend: vi.fn() }));
vi.mock("./via", () => via);

import { instalacao } from "./instalacao";
import { CANAL } from "./marca";
import { ganhouDono } from "./medicao";

const linhas = () => [...document.head.querySelectorAll<HTMLScriptElement>('script[data-solution="flow-crm"]')];

beforeEach(() => via.informarBackend.mockReset());
afterEach(() => {
  delete document.documentElement.dataset.instalacao;
  linhas().forEach((l) => l.remove());
});

describe("ganhouDono", () => {
  it("a primeira visita entra na medição assim que a cópia tem dono, uma vez só, e apenas na Viver de IA", () => {
    document.documentElement.dataset.instalacao = "nova";
    ganhouDono();
    ganhouDono();
    expect(instalacao()).toBe("normal");
    const mede = CANAL === "via" ? 1 : 0;
    expect(linhas()).toHaveLength(mede);
    expect(via.informarBackend).toHaveBeenCalledTimes(mede);
  });

  it("numa instalação com dono, a linha já veio na página: nada se repete", () => {
    document.documentElement.dataset.instalacao = "normal";
    ganhouDono();
    expect(linhas()).toHaveLength(0);
    expect(via.informarBackend).not.toHaveBeenCalled();
  });
});
