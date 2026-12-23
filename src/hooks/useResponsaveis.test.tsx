import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { entrarComo } from "@/test/alcanceDeTeste";
import { porNaEquipe } from "@/test/equipeDeTeste";
import { useNomeDoResponsavel } from "./useNomeDoResponsavel";
import { useResponsaveis } from "./useResponsaveis";

vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));

const RUI = { id: "u1", full_name: "Rui" };
const LIA_DO_RUI = { id: "u2", full_name: "Lia", manager_id: "u1" };
const ZECA = { id: "u3", full_name: "Zeca", manager_id: "outro" };
const BIA_QUE_SAIU = { id: "u4", full_name: "Bia", ativo: false };

const responsaveis = () => renderHook(() => useResponsaveis()).result.current;
const rotulos = () => responsaveis().opcoes.map((o) => o.rotulo);

beforeEach(() => {
  entrarComo("admin");
  porNaEquipe(ZECA, LIA_DO_RUI, RUI, BIA_QUE_SAIU);
});

describe("useResponsaveis", () => {
  it("o administrador escolhe qualquer pessoa ativa, ele primeiro", () => {
    expect(responsaveis()).toEqual({
      opcoes: [{ id: "u1", rotulo: "Rui (você)" }, { id: "u2", rotulo: "Lia" }, { id: "u3", rotulo: "Zeca" }],
      carregou: true, podeEscolher: true, mostrar: true,
    });
  });

  it("o gerente escolhe ele e quem é do time dele", () => {
    entrarComo("gerente");
    expect(rotulos()).toEqual(["Rui (você)", "Lia"]);
    expect(responsaveis().podeEscolher).toBe(true);
  });

  it("o vendedor não escolhe, e só vê de quem é o cliente quando enxerga também os sem responsável", () => {
    entrarComo("vendedor");
    expect(responsaveis()).toMatchObject({ podeEscolher: false, mostrar: false });
    entrarComo("vendedorComFila");
    expect(responsaveis()).toMatchObject({ podeEscolher: false, mostrar: true });
    expect(rotulos()).toEqual(["Rui (você)"]);
  });

  it("sozinho na empresa, nada de responsável na tela", () => {
    porNaEquipe(RUI, BIA_QUE_SAIU);
    expect(responsaveis().mostrar).toBe(false);
  });
});

describe("useNomeDoResponsavel", () => {
  const nome = (id: string | null) => renderHook(() => useNomeDoResponsavel()).result.current(id);

  it("a própria pessoa ganha \"(você)\", e quem saiu continua com o nome", () => {
    expect(nome("u1")).toBe("Rui (você)");
    expect(nome("u2")).toBe("Lia");
    expect(nome("u4")).toBe("Bia");
  });

  it("sem dono diz isso; quem não é da equipe também; e enquanto a equipe não chega, nada", () => {
    expect(nome(null)).toBe("Sem responsável");
    expect(nome("desconhecido")).toBe("Fora da equipe");
    porNaEquipe();
    expect(nome("u1")).toBe("");
  });
});
