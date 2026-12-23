import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor } from "@/test/supabaseDeTeste";
import { useNpsReport } from "./useNps";
import { useSlaReport } from "./useSlaReport";
import type { ReportFilters } from "./useReports";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));

const FILTRO: ReportFilters = { from: "2026-11-05T03:00:00.000Z", to: "2026-11-12T02:59:59.999Z", dias: 7 };

function montar<T>(hook: () => T) {
  // O mesmo do App.tsx: sem o "relê sempre" do hook, o cartão mostraria o número da primeira visita do dia.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: true, refetchOnWindowFocus: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return { abrir: () => renderHook(hook, { wrapper }) };
}
const leituras = (tabela: string) => servidor.pedidos.filter((p) => p.tabela === tabela);

beforeEach(() => servidor.zerar());

describe("useSlaReport", () => {
  const conversa = (i: number, extra: Record<string, unknown> = {}) => ({
    id: `c${i}`, channel: "whatsapp", assigned_to: "u1", created_at: new Date(Date.UTC(2026, 10, 6) + i * 60_000).toISOString(),
    first_response_minutes: 10, sla_breached: false, ...extra,
  });

  it("montar de novo com o mesmo filtro lê de novo", async () => {
    const { abrir } = montar(() => useSlaReport(FILTRO));
    const primeira = abrir();
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    expect(leituras("conversations")).toHaveLength(1);
    primeira.unmount();
    const segunda = abrir();
    await waitFor(() => expect(leituras("conversations")).toHaveLength(2));
    await waitFor(() => expect(segunda.result.current.isFetching).toBe(false));
  });

  // Uma chamada só traz 1.000: com mais, a média e as violações eram de um pedaço das conversas.
  it("conta todas as conversas do período, mesmo com mais de 1.000", async () => {
    const todas = Array.from({ length: 2300 }, (_, i) => conversa(i, i < 1200 ? { sla_breached: true, first_response_minutes: 90 } : {}));
    servidor.responder = (p) => {
      const ids = filtro(p, "in", "id") as string[] | undefined;
      return ids
        ? ids.map((id) => ({ id, channel: "whatsapp", phone_number: "5511987654321", channel_contact_name: null, contact: null }))
        : todas;
    };
    const { result } = montar(() => useSlaReport(FILTRO)).abrir();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const sla = result.current.data!;
    expect([sla.totalConsidered, sla.answered, sla.breachCount, sla.withinRate]).toEqual([2300, 2300, 1200, 48]);
    expect(sla.byAgent).toEqual([{ key: "u1", avgMinutes: 52, count: 2300 }]);
    // A lista traz as 50 mais recentes, com o telefone como a equipe lê.
    expect(sla.breaches).toHaveLength(50);
    expect(sla.breaches[0]).toMatchObject({ id: "c1199", name: "(11) 98765-4321" });
  });
});

describe("useNpsReport", () => {
  it("montar de novo com o mesmo filtro lê de novo", async () => {
    const { abrir } = montar(() => useNpsReport(FILTRO));
    const primeira = abrir();
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    primeira.unmount();
    const segunda = abrir();
    await waitFor(() => expect(leituras("nps_responses")).toHaveLength(2));
    await waitFor(() => expect(segunda.result.current.isFetching).toBe(false));
  });

  it("conta todas as respostas do período, mesmo com mais de 1.000", async () => {
    servidor.responder = () => Array.from({ length: 1500 }, (_, i) => ({
      score: i < 1000 ? 10 : 3, comment: null, channel: "whatsapp", agent_id: null, sent_at: FILTRO.from, responded_at: FILTRO.from,
    }));
    const { result } = montar(() => useNpsReport(FILTRO)).abrir();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toMatchObject({ responses: 1500, promoters: 1000, detractors: 500, nps: 33 });
  });
});
