import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMeuAlcance } from "./useMeuAlcance";
import type { RegrasDaEquipe } from "./useRegrasDaEquipe";

/** O que cada papel vê, nas mesmas combinações que o banco aplica. */

const { sessao, regras } = vi.hoisted(() => ({
  sessao: { valor: {} as Record<string, unknown> },
  regras: { carteira: "propria", distribuicao: "fila" } as RegrasDaEquipe,
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => sessao.valor }));
vi.mock("@/hooks/useRegrasDaEquipe", () => ({ useRegrasDaEquipe: () => regras }));

function como(role: "admin" | "member", crm_role: "diretor" | "gerente" | "vendedor" | null) {
  sessao.valor = { user: { id: "u1" }, role, profile: { crm_role } };
  return renderHook(() => useMeuAlcance()).result.current;
}

beforeEach(() => {
  regras.carteira = "propria";
  regras.distribuicao = "fila";
});

describe("useMeuAlcance", () => {
  it.each([
    ["admin", null, "admin"],
    ["member", "diretor", "diretor"],
  ] as const)("%s/%s vê a empresa inteira, com qualquer regra", (role, crm, papel) => {
    regras.distribuicao = "rodizio";
    expect(como(role, crm)).toEqual({ eu: "u1", papel, veTudo: true, soOsMeus: false, veSemResponsavel: true });
  });

  it("o gerente vê o time dele e os sem responsável, não a empresa inteira", () => {
    regras.distribuicao = "rodizio";
    expect(como("member", "gerente")).toEqual({
      eu: "u1", papel: "gerente", veTudo: false, soOsMeus: false, veSemResponsavel: true,
    });
  });

  it("o vendedor vê só os dele; com a fila aberta, também os sem responsável", () => {
    expect(como("member", "vendedor")).toEqual({
      eu: "u1", papel: "vendedor", veTudo: false, soOsMeus: true, veSemResponsavel: true,
    });
    for (const distribuicao of ["gestor", "rodizio"] as const) {
      regras.distribuicao = distribuicao;
      expect(como("member", "vendedor").veSemResponsavel).toBe(false);
    }
  });

  it("com a carteira aberta para todos, o vendedor também vê tudo", () => {
    regras.carteira = "todos";
    regras.distribuicao = "rodizio";
    expect(como("member", "vendedor")).toEqual({
      eu: "u1", papel: "vendedor", veTudo: true, soOsMeus: false, veSemResponsavel: true,
    });
  });

  it("membro sem função no CRM vale como vendedor, o papel que vê menos", () => {
    expect(como("member", null).soOsMeus).toBe(true);
  });

  it("antes de a sessão chegar, ninguém vê mais do que deve", () => {
    sessao.valor = { user: null, role: null, profile: null };
    const { result } = renderHook(() => useMeuAlcance());
    expect(result.current).toMatchObject({ eu: null, veTudo: false, soOsMeus: true });
  });
});
