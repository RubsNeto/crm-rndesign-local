import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor } from "@/test/supabaseDeTeste";
import { useDesligarPainel, useFeedDoPainel, useGerarCodigoDoPainel } from "./useFeedDoPainel";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const leituras = () => servidor.pedidos.filter((p) => p.tabela === "subido_feed_settings");

beforeEach(() => {
  servidor.zerar();
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => vi.useRealTimers());

describe("o acesso do My Dashboard", () => {
  it("lê só a linha da empresa e só o que a tela pode ver", async () => {
    servidor.responder = () => [{ api_key_last4: "9f2c", last_read_at: null }];
    const { result } = renderHook(() => useFeedDoPainel(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ api_key_last4: "9f2c", last_read_at: null }));
    const [p] = leituras();
    // O resumo da chave não tem leitura liberada: pedir a coluna derrubaria a tela inteira.
    expect(p.colunas).toBe("api_key_last4, last_read_at");
    expect(filtro(p, "eq", "org_id")).toBe("org-1");
  });

  it("quem nunca ligou não tem linha: é null, não erro", async () => {
    const { result } = renderHook(() => useFeedDoPainel(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("confere sozinha até o painel ler pela primeira vez, e então para", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lida: string | null = null;
    servidor.responder = () => [{ api_key_last4: "9f2c", last_read_at: lida }];
    const { result } = renderHook(() => useFeedDoPainel(), { wrapper });
    await waitFor(() => expect(leituras()).toHaveLength(1));
    lida = "2026-12-22T10:31:00Z";
    await act(async () => { await vi.advanceTimersByTimeAsync(15_100); });
    await waitFor(() => expect(result.current.data?.last_read_at).toBe(lida));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(leituras()).toHaveLength(2);
  });

  it("gerar devolve o código pronto e relê a situação", async () => {
    servidor.chamar = () => "feed_abc";
    const { result } = renderHook(() => ({ feed: useFeedDoPainel(), gerar: useGerarCodigoDoPainel() }), { wrapper });
    await waitFor(() => expect(result.current.feed.isSuccess).toBe(true));
    let codigo = "";
    await act(async () => { codigo = await result.current.gerar.mutateAsync(); });
    expect(codigo).toMatch(/^subido1\.[A-Za-z0-9_-]+$/);
    expect(servidor.chamadas.map(([nome]) => nome)).toEqual(["gerar_chave_do_painel"]);
    await waitFor(() => expect(leituras()).toHaveLength(2));
  });

  it("desligar apaga a chave e relê", async () => {
    const { result } = renderHook(() => ({ feed: useFeedDoPainel(), desligar: useDesligarPainel() }), { wrapper });
    await waitFor(() => expect(result.current.feed.isSuccess).toBe(true));
    await act(async () => { await result.current.desligar.mutateAsync(); });
    expect(servidor.chamadas.map(([nome]) => nome)).toEqual(["desligar_chave_do_painel"]);
    await waitFor(() => expect(leituras()).toHaveLength(2));
  });

  it("a recusa do banco chega a quem chamou", async () => {
    servidor.chamar = () => new Error("Só um administrador liga o painel.");
    const { result } = renderHook(() => ({ gerar: useGerarCodigoDoPainel(), desligar: useDesligarPainel() }), { wrapper });
    await act(async () => {
      await expect(result.current.gerar.mutateAsync()).rejects.toMatchObject({ message: "Só um administrador liga o painel." });
      await expect(result.current.desligar.mutateAsync()).rejects.toMatchObject({ message: "Só um administrador liga o painel." });
    });
  });
});
