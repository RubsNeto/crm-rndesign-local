import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSalesGoals } from "./useSalesGoals";

/**
 * De onde vem o realizado: a meta do time é contada no banco (o vendedor acompanha sem ver os
 * clientes dos colegas), e só a meta de uma pessoa lê os registros do período.
 */

const { banco } = vi.hoisted(() => ({
  banco: { metas: [] as Record<string, unknown>[], tabelas: [] as string[], rpc: vi.fn() },
}));

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: banco.rpc,
    from(tabela: string) {
      banco.tabelas.push(tabela);
      const linhas = tabela === "sales_goals"
        ? banco.metas
        : tabela === "contacts" ? [{ id: "c1", owner_id: "u1", created_at: "2026-11-05T12:00:00Z", source: null }] : [];
      const elo: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok, falha),
      };
      for (const m of ["select", "eq", "lte", "gte", "order", "or", "is", "not", "neq", "range"]) elo[m] = () => elo;
      return elo;
    },
  },
}));

const meta = (id: string, extra: object) => ({
  id, org_id: "org-1", goal_type: "contacts", assign_type: "team", user_id: null, target_value: 10, filters: {},
  period_kind: "mes", period_start: "2026-11-01", period_end: "2026-11-30", ...extra,
});

function ler() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return renderHook(() => useSalesGoals({ inicio: "2026-11-01", fim: "2026-11-30" }), { wrapper }).result;
}

beforeEach(() => {
  banco.tabelas = [];
  banco.rpc.mockReset().mockResolvedValue({ data: [], error: null });
});

describe("useSalesGoals: de onde vem o realizado", () => {
  it("só metas do time: a conta é do banco, e nenhum registro de cliente é lido", async () => {
    banco.metas = [meta("m1", {}), meta("m2", { goal_type: "conversion_rate" })];
    banco.rpc.mockResolvedValue({ data: [{ meta_id: "m1", realizado: "7" }, { meta_id: "m2", realizado: null }], error: null });
    const result = ler();
    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(banco.rpc).toHaveBeenCalledWith("realizado_das_metas_do_time", { p_metas: ["m1", "m2"] });
    expect(banco.tabelas).toEqual(["sales_goals"]);
    expect(result.current.data!.map((m) => m.realizado)).toEqual([7, null]);
    expect(result.current.data![0].progresso.percentual).toBe(70);
  });

  it("a meta de uma pessoa é contada pelos registros dela, sem perguntar ao banco", async () => {
    banco.metas = [meta("m1", { assign_type: "individual", user_id: "u1" })];
    const result = ler();
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(banco.rpc).not.toHaveBeenCalled();
    expect(result.current.data![0].realizado).toBe(1);
  });

  it("se a conta do time falha, a tela mostra o erro, não uma meta zerada", async () => {
    banco.metas = [meta("m1", {})];
    banco.rpc.mockResolvedValue({ data: null, error: new Error("caiu") });
    const result = ler();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
