import type { OrgMember } from "@/hooks/useOrgMembers";

/**
 * A equipe da empresa, para os testes de tela:
 * `vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"))`.
 * Começa vazia; o teste põe as pessoas com `porNaEquipe` no `beforeEach`.
 */
let membros: OrgMember[] = [];

export function porNaEquipe(...pessoas: (Pick<OrgMember, "id" | "full_name"> & Partial<OrgMember>)[]) {
  membros = pessoas.map((p) => ({ email: null, crm_role: "agente", manager_id: null, ativo: true, ...p }));
}

export function useOrgMembers() {
  return { data: membros.filter((m) => m.ativo), isLoading: false, isError: false };
}

export function useOrgMemberNames(): Map<string, string> {
  return new Map(membros.map((m) => [m.id, m.full_name]));
}
