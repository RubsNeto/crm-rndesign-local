import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDeleteAppointment, useSaveAppointment, useSetAppointmentStatus } from "@/hooks/useAgenda";
import { filtro, servidor } from "@/test/supabaseDeTeste";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const NOVA = { title: "Visita", contact_id: null, owner_id: "u2", starts_at: "2026-12-23T13:00:00Z", duration_minutes: 30 };
const recusa = (status: number, corpo: unknown) => new FunctionsHttpError(new Response(JSON.stringify(corpo), { status }));

beforeEach(() => {
  servidor.zerar();
  servidor.responder = (p) => (p.tabela === "appointments" ? { id: "r1", owner_id: "u2" } : []);
  vi.mocked(toast.error).mockClear();
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

/** Grava (ou cancela) e espera a resposta da function chegar. */
async function espelhar(resposta: unknown, cancelar = false) {
  servidor.chamar = () => resposta;
  const { result } = renderHook(() => ({ salvar: useSaveAppointment(), mudar: useSetAppointmentStatus() }), { wrapper });
  await act(async () => {
    if (cancelar) await result.current.mudar.mutateAsync({ id: "r1", status: "cancelled" });
    else await result.current.salvar.mutateAsync(NOVA);
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(servidor.chamadas[0]).toEqual(["calendar", { action: "sync_event", appointment_id: "r1" }]);
}

describe("a reunião no calendário do responsável (TRV-9)", () => {
  it("deu certo, ou não há calendário para atualizar: nenhum aviso", async () => {
    await espelhar({ ok: true, calendar_sync_status: "synced" });
    // A resposta da function de antes a quem não tem calendário próprio.
    await espelhar(recusa(404, { error: "Nenhum calendário conectado." }));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("a function não respondeu: a reunião está salva, e a pessoa fica sabendo do calendário", async () => {
    await espelhar(recusa(500, { error: "Erro inesperado" }));
    expect(toast.error).toHaveBeenCalledWith("A reunião foi salva, mas o calendário conectado não foi atualizado.", expect.anything());
  });

  it("o calendário recusou: avisa também, e ao cancelar o texto é o do cancelamento", async () => {
    await espelhar({ ok: true, calendar_sync_status: "error", calendar_sync_error: "invalid grant" }, true);
    expect(toast.error).toHaveBeenCalledWith("A reunião foi cancelada, mas o calendário conectado não foi atualizado.", expect.anything());
  });

  it("\"Tentar de novo\" manda a mesma reunião outra vez", async () => {
    await espelhar(recusa(500, {}));
    const { action } = vi.mocked(toast.error).mock.calls[0][1] as { action: { label: string; onClick: (e: never) => void } };
    expect(action.label).toBe("Tentar de novo");
    servidor.chamar = () => ({ ok: true, calendar_sync_status: "synced" });
    action.onClick(undefined as never);
    await waitFor(() => expect(servidor.chamadas).toHaveLength(2));
    expect(servidor.chamadas[1]).toEqual(servidor.chamadas[0]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("excluir a reunião cancelada (AOV-6)", () => {
  const excluir = async () => {
    const { result } = renderHook(() => useDeleteAppointment(), { wrapper });
    let erro: Error | null = null;
    await act(async () => { await result.current.mutateAsync("r1").catch((e: Error) => { erro = e; }); });
    return erro as Error | null;
  };
  const apagadas = () => servidor.pedidos.filter((p) => p.acao === "delete").map((p) => [p.tabela, filtro(p, "eq", "id")]);

  it("apaga só se ainda está cancelada, e leva junto o registro do histórico, que o banco não apaga", async () => {
    servidor.responder = (p) => (p.tabela === "appointments" ? [{ id: "r1", activity_id: "a1" }] : []);
    expect(await excluir()).toBeNull();
    expect(apagadas()).toEqual([["appointments", "r1"], ["activities", "a1"]]);
    expect(filtro(servidor.pedidos[0], "eq", "status")).toBe("cancelled");
  });

  it("sem linha apagada, não finge que excluiu", async () => {
    servidor.responder = () => [];
    expect((await excluir())?.message).toBe("Essa reunião não está mais cancelada, ou já foi excluída.");
    expect(apagadas()).toEqual([["appointments", "r1"]]);
  });

  it("se só o registro do histórico ficou, diz isso", async () => {
    servidor.responder = (p) => (p.tabela === "appointments" ? [{ id: "r1", activity_id: "a1" }] : new Error("permission denied"));
    expect((await excluir())?.message).toBe("A reunião foi excluída, mas o registro dela continua no histórico do contato.");
  });
});
