import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SO_ADMINISTRADOR_FAZ } from "@/lib/acesso";
import { GUIAS, type Guia } from "@/lib/ajuda/guias";
import { GuiaDetalhe } from "./GuiaDetalhe";

/**
 * O guia aberto para cada papel: quem é da equipe não encontra atalho nem botão de tela de
 * administrador, e no lugar do botão lê com quem falar. Quem administra tem todos.
 */

const auth = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));

// A lista é escrita à mão de propósito: o teste não pergunta à regra que ele confere.
const DA_EQUIPE = ["/settings", "/settings/perfil", "/settings/notifications", "/settings/agenda"];

function abrir(guia: Guia) {
  const { unmount } = render(
    <MemoryRouter>
      <GuiaDetalhe guia={guia} onClose={() => {}} />
    </MemoryRouter>,
  );
  const caixa = screen.getByTestId("ajuda-guia");
  const visto = {
    destinos: Array.from(caixa.querySelectorAll("a")).map((a) => a.getAttribute("href")!),
    botao: within(caixa).queryByTestId("ajuda-guia-ir")?.getAttribute("href") ?? null,
    aviso: !!within(caixa).queryByText(SO_ADMINISTRADOR_FAZ),
  };
  unmount();
  return visto;
}

beforeEach(() => {
  auth.isAdmin = true;
});

describe("GuiaDetalhe", () => {
  it("quem é da equipe: nenhum guia leva ao que a pessoa não abre; no lugar do botão, com quem falar", () => {
    auth.isAdmin = false;
    const vistos = GUIAS.map((g) => ({ id: g.id, ...abrir(g) }));
    for (const v of vistos) {
      expect(v.destinos.filter((d) => d.startsWith("/settings") && !DA_EQUIPE.includes(d.split(/[?#]/)[0])), v.id).toEqual([]);
      // Ou o botão da tela, ou o aviso: nunca os dois, nunca nenhum.
      expect(v.aviso, v.id).toBe(v.botao === null);
    }
    expect(vistos.filter((v) => v.aviso).length).toBeGreaterThan(5);
    // O passo que a pessoa faz sozinha continua com o atalho.
    expect(vistos.find((v) => v.id === "agenda")!.destinos).toContain("/settings/agenda");
  });

  it("quem administra: o botão e os atalhos de sempre", () => {
    for (const g of GUIAS) {
      const v = abrir(g);
      expect(v.botao, g.id).toBe(g.onde.to);
      expect(v.aviso, g.id).toBe(false);
      expect(v.destinos, g.id).toEqual([...g.passos.flatMap((p) => (p.link ? [p.link.to] : [])), g.onde.to]);
    }
  });
});
