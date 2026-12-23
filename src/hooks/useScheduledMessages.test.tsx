import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SCHEDULED_STATUS_LABEL, useCancelScheduledMessage } from "./useScheduledMessages";

const banco = vi.hoisted(() => ({ achada: null as { id: string } | null, filtros: [] as [string, unknown][] }));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, profile: { org_id: "org-1" } }) }));
vi.mock("@/integrations/supabase/client", () => {
  const c: Record<string, unknown> = {};
  for (const m of ["from", "update", "select"]) c[m] = () => c;
  c.eq = (coluna: string, valor: unknown) => { banco.filtros.push([coluna, valor]); return c; };
  c.maybeSingle = async () => ({ data: banco.achada, error: null });
  return { supabase: c };
});

function preparar() {
  const cliente = new QueryClient();
  const invalidar = vi.spyOn(cliente, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return { ...renderHook(() => useCancelScheduledMessage(), { wrapper }), invalidar };
}

beforeEach(() => { banco.filtros = []; });

describe("cancelar a mensagem agendada", () => {
  it("cancela só a que ainda não saiu", async () => {
    banco.achada = { id: "m1" };
    const { result } = preparar();
    await act(() => result.current.mutateAsync({ id: "m1", contactId: "c1" }));
    expect(banco.filtros).toEqual([["id", "m1"], ["status", "pending"]]);
  });

  it("se o envio passou na frente, avisa e atualiza a lista", async () => {
    banco.achada = null;
    const { result, invalidar } = preparar();
    let erro: unknown;
    await act(async () => { await result.current.mutateAsync({ id: "m1", contactId: "c1" }).catch((e) => { erro = e; }); });
    expect((erro as Error).message).toBe("Esta mensagem não está mais agendada: já foi enviada ou cancelada.");
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["scheduled-messages", "c1"] });
  });

  it("a mensagem que está saindo tem nome na tela", () => {
    expect(SCHEDULED_STATUS_LABEL.sending).toBe("Enviando");
  });
});
