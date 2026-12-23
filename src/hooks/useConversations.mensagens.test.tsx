import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMessages, usePassarConversa } from "./useConversations";

/** As mensagens de uma conversa longa e a passagem para outra pessoa. */

const { banco } = vi.hoisted(() => ({
  banco: { fio: [] as { id: string; sent_at: string }[], chamadas: [] as unknown[][], rpc: vi.fn() },
}));

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => {
  // Como o PostgREST: ordena, e nunca entrega mais de 1.000 linhas.
  const consulta = () => {
    let crescente = true;
    let limite = 1000;
    const elo: Record<string, unknown> = {
      select: () => elo,
      eq: (...a: unknown[]) => {
        banco.chamadas.push(["eq", ...a]);
        return elo;
      },
      order: (_c: string, o: { ascending: boolean }) => {
        crescente = o.ascending;
        return elo;
      },
      limit: (n: number) => {
        limite = Math.min(n, 1000);
        return elo;
      },
      then: (ok: (r: unknown) => unknown) => {
        const linhas = [...banco.fio].sort((a, b) => a.sent_at.localeCompare(b.sent_at) * (crescente ? 1 : -1));
        return Promise.resolve({ data: linhas.slice(0, limite), error: null }).then(ok);
      },
    };
    return elo;
  };
  const canal = { on: () => canal, subscribe: () => canal };
  return { supabase: { from: consulta, rpc: banco.rpc, channel: () => canal, removeChannel: () => undefined } };
});

function montar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}
const fio = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `m${i}`, sent_at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString() }));

beforeEach(() => {
  banco.fio = [];
  banco.chamadas = [];
  banco.rpc.mockReset().mockResolvedValue({ data: null, error: null });
});

describe("useMessages", () => {
  it("a conversa vem na ordem de leitura, da mais antiga para a mais nova", async () => {
    banco.fio = fio(3);
    const { result } = renderHook(() => useMessages("k1"), { wrapper: montar().wrapper });
    await waitFor(() => expect(result.current.data?.map((m) => m.id)).toEqual(["m0", "m1", "m2"]));
    expect(banco.chamadas).toContainEqual(["eq", "conversation_id", "k1"]);
  });

  it("com mais de 1.000 mensagens, a última é sempre a de agora", async () => {
    banco.fio = fio(1500);
    const { result } = renderHook(() => useMessages("k1"), { wrapper: montar().wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1000));
    expect(result.current.data!.at(-1)!.id).toBe("m1499");
    expect(result.current.data![0].id).toBe("m500");
  });
});

describe("usePassarConversa", () => {
  it("passa pela função do banco, que tira da IA e deixa o cliente com o dono", async () => {
    const { queryClient, wrapper } = montar();
    const reler = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => usePassarConversa(), { wrapper });
    await act(() => result.current.mutateAsync({ conversationId: "k1", para: "u2" }));
    expect(banco.rpc).toHaveBeenCalledWith("passar_conversa", {
      p_conversa: "k1", p_para: "u2", p_com_o_cliente: false, p_tirar_da_ia: true,
    });
    expect(reler).toHaveBeenCalledWith({ queryKey: ["conversations", "org-1"] });
    expect(reler).toHaveBeenCalledWith({ queryKey: ["agent-conversations", "org-1"] });
    expect(reler).toHaveBeenCalledWith({ queryKey: ["contacts", "org-1"] });
  });

  it("pode levar o cliente junto e pode manter a IA atendendo", async () => {
    const { result } = renderHook(() => usePassarConversa(), { wrapper: montar().wrapper });
    await act(() => result.current.mutateAsync({ conversationId: "k1", para: "u2", comOCliente: true, manterIA: true }));
    expect(banco.rpc).toHaveBeenCalledWith("passar_conversa", {
      p_conversa: "k1", p_para: "u2", p_com_o_cliente: true, p_tirar_da_ia: false,
    });
  });

  it("a recusa do banco chega a quem chamou", async () => {
    banco.rpc.mockResolvedValue({ data: null, error: { message: "Não achei essa conversa na sua carteira." } });
    const { result } = renderHook(() => usePassarConversa(), { wrapper: montar().wrapper });
    let erro: unknown;
    await act(() => result.current.mutateAsync({ conversationId: "k1", para: "u2" }).catch((e) => void (erro = e)));
    expect(erro).toEqual({ message: "Não achei essa conversa na sua carteira." });
  });
});
