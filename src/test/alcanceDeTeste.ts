import type { MeuAlcance } from "@/hooks/useMeuAlcance";

/**
 * O que a pessoa logada enxerga, para os testes de tela:
 * `vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"))`.
 * Começa como administrador; o teste troca com `entrarComo` e volta no `beforeEach`.
 */
const PAPEIS_DE_TESTE = {
  admin: { papel: "admin", veTudo: true, soOsMeus: false, veSemResponsavel: true },
  gerente: { papel: "gerente", veTudo: false, soOsMeus: false, veSemResponsavel: true },
  vendedor: { papel: "vendedor", veTudo: false, soOsMeus: true, veSemResponsavel: false },
  vendedorComFila: { papel: "vendedor", veTudo: false, soOsMeus: true, veSemResponsavel: true },
} as const satisfies Record<string, Omit<MeuAlcance, "eu">>;

let atual: MeuAlcance = { eu: "u1", ...PAPEIS_DE_TESTE.admin };

export function entrarComo(papel: keyof typeof PAPEIS_DE_TESTE, eu: string | null = "u1") {
  atual = { eu, ...PAPEIS_DE_TESTE[papel] };
}

export function useMeuAlcance(): MeuAlcance {
  return atual;
}
