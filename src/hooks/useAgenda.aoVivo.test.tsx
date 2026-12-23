import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppointments, useSetAppointmentStatus } from "./useAgenda";

/** A Agenda acompanha o que a IA, o Cal.com e a equipe marcam sem recarregar a página. */
const banco = vi.hoisted(() => ({
  leituras: 0,
  canais: [] as { topico: string; filtro: Record<string, unknown>; avisar: () => void }[],
  removidos: 0,
  gravados: [] as Record<string, unknown>[],
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, profile: { org_id: "org-1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = () => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "gte", "lt"]) c[m] = () => c;
    c.order = async () => { banco.leituras++; return { data: [], error: null }; };
    c.update = (campos: Record<string, unknown>) => { banco.gravados.push(campos); return c; };
    c.single = async () => ({ data: { id: "r1", owner_id: null }, error: null });
    return c;
  };
  const canal = (topico: string) => {
    const api = {
      on: (_tipo: string, filtro: Record<string, unknown>, avisar: () => void) => { banco.canais.push({ topico, filtro, avisar }); return api; },
      subscribe: () => api,
    };
    return api;
  };
  return { supabase: { from: consulta, channel: canal, removeChannel: () => { banco.removidos++; } } };
});

function comCliente() {
  // O mesmo padrão do app: nada fica velho sozinho.
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  banco.leituras = 0;
  banco.canais = [];
  banco.removidos = 0;
  banco.gravados = [];
});

describe("Agenda ao vivo", () => {
  it("ouve as reuniões da empresa e lê a semana de novo quando uma muda", async () => {
    renderHook(() => useAppointments("2026-12-21", "2026-12-28"), { wrapper: comCliente() });
    await waitFor(() => expect(banco.leituras).toBe(1));
    expect(banco.canais).toHaveLength(1);
    expect(banco.canais[0].filtro).toMatchObject({ table: "appointments", filter: "org_id=eq.org-1" });
    await act(async () => banco.canais[0].avisar());
    await waitFor(() => expect(banco.leituras).toBe(2));
  });

  it("ao voltar para a tela, lê de novo: sem o canal, o que mudou não foi visto", async () => {
    const wrapper = comCliente();
    const { unmount } = renderHook(() => useAppointments("2026-12-21", "2026-12-28"), { wrapper });
    await waitFor(() => expect(banco.leituras).toBe(1));
    unmount();
    expect(banco.removidos).toBe(1);
    renderHook(() => useAppointments("2026-12-21", "2026-12-28"), { wrapper });
    await waitFor(() => expect(banco.leituras).toBe(2));
  });

  it("corrigir para Realizada tira a marca de falta", async () => {
    const { result } = renderHook(() => useSetAppointmentStatus(), { wrapper: comCliente() });
    await act(() => result.current.mutateAsync({ id: "r1", status: "completed" }));
    expect(banco.gravados).toEqual([{ status: "completed", no_show_marked_at: null }]);
  });
});
