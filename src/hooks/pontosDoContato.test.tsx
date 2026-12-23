// O banco soma os pontos do contato quando nasce um negócio ou uma reunião. A ficha e a lista já
// abertas mostrariam o número de antes: quem cria manda reler.
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveAppointment } from "@/hooks/useAgenda";
import { useCreateDeal } from "@/hooks/useDeals";
import { servidor } from "@/test/supabaseDeTeste";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const DA_FICHA = [["contacts", "org-1", "pagina"], ["contact", "c1"], ["score-history", "c1", 50]];
const marcadas = () => DA_FICHA.filter((queryKey) => cliente.getQueryState(queryKey)?.isInvalidated);

beforeEach(() => {
  servidor.zerar();
  servidor.responder = () => ({ id: "x1", owner_id: null });
  // Como no app: nada fica velho sozinho.
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  for (const queryKey of DA_FICHA) cliente.setQueryData(queryKey, []);
});

describe("os pontos do contato depois de criar", () => {
  it("um negócio: a lista, a ficha e o histórico dos pontos são lidos de novo", async () => {
    const { result } = renderHook(() => useCreateDeal(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ title: "Plano anual", contact_id: "c1" }); });
    expect(marcadas()).toEqual(DA_FICHA);
  });

  it("uma reunião: a mesma coisa", async () => {
    const { result } = renderHook(() => useSaveAppointment(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        title: "Visita", contact_id: "c1", owner_id: null, starts_at: "2026-12-23T13:00:00Z", duration_minutes: 30,
      });
    });
    expect(marcadas()).toEqual(DA_FICHA);
  });
});
