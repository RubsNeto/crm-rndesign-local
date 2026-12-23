import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCalls, useCreateVoiceCampaign, useVoiceAction, useVoiceCampaigns, useVoiceStatus } from "@/hooks/useVoz";
import { servidor } from "@/test/supabaseDeTeste";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;

beforeEach(() => {
  servidor.zerar();
  // Como o app (App.tsx): guarda tudo e não relê sozinho.
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
});
afterEach(() => vi.useRealTimers());

const leiturasDe = (tabela: string) => servidor.pedidos.filter((p) => p.tabela === tabela && p.acao === "select").length;

describe("Voz: as ligações", () => {
  it("cada tela aberta tem o seu canal", () => {
    renderHook(() => [useCalls(), useCalls()], { wrapper });
    expect(servidor.canais).toHaveLength(2);
    expect(new Set(servidor.canais).size).toBe(2);
  });

  it("ao voltar para a tela, a lista é lida de novo", async () => {
    const primeira = renderHook(() => useCalls(), { wrapper });
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    primeira.unmount();
    renderHook(() => useCalls(), { wrapper });
    await waitFor(() => expect(leiturasDe("calls")).toBe(2));
  });

  it("a ação que falha também relê: a ligação que não saiu e o número pela metade ficam gravados", async () => {
    servidor.chamar = (_nome, corpo) =>
      (corpo as { action: string }).action === "status" ? { numbers: [] } : new Error("Não atendeu.");
    const { result } = renderHook(() => ({ ligacoes: useCalls(), status: useVoiceStatus(), acao: useVoiceAction() }), { wrapper });
    await waitFor(() => expect(result.current.ligacoes.isSuccess && result.current.status.isSuccess).toBe(true));
    const situacoes = () => servidor.chamadas.filter(([, corpo]) => (corpo as { action: string }).action === "status").length;
    expect([leiturasDe("calls"), situacoes()]).toEqual([1, 1]);
    await act(async () => {
      await result.current.acao.mutateAsync({ action: "call_outbound", contact_id: "c1" }).catch(() => undefined);
    });
    await waitFor(() => expect([leiturasDe("calls"), situacoes()]).toEqual([2, 2]));
  });
});

describe("Voz: a situação", () => {
  it("as credenciais mudaram em Integrações, que marca a leitura: ao abrir, ela é lida de novo", async () => {
    const primeira = renderHook(() => useVoiceStatus(), { wrapper });
    await waitFor(() => expect(primeira.result.current.isSuccess).toBe(true));
    primeira.unmount();
    await cliente.invalidateQueries({ queryKey: ["voice-status"] });
    renderHook(() => useVoiceStatus(), { wrapper });
    await waitFor(() => expect(servidor.chamadas).toHaveLength(2));
  });
});

describe("Voz: as campanhas", () => {
  /** Quantas vezes a lista é lida em um minuto com a tela aberta. */
  async function leiturasEmUmMinuto(situacao: string) {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    servidor.responder = () => [{ id: "cp1", status: situacao }];
    const { result, unmount } = renderHook(() => useVoiceCampaigns(), { wrapper });
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));
    const antes = leiturasDe("voice_campaigns");
    for (let i = 0; i < 4; i++) await act(() => vi.advanceTimersByTimeAsync(15_000));
    const leituras = leiturasDe("voice_campaigns") - antes;
    unmount();
    return leituras;
  }

  it("com uma em andamento, os números são relidos sozinhos", async () => {
    expect(await leiturasEmUmMinuto("running")).toBeGreaterThanOrEqual(3);
  });

  it("sem nenhuma em andamento, não há o que acompanhar", async () => {
    expect(await leiturasEmUmMinuto("completed")).toBe(0);
  });

  it("a campanha gravada que não começou diz onde retomar, e já aparece na lista", async () => {
    servidor.responder = (p) => {
      if (p.acao === "update") return new Error("permission denied for table voice_campaigns");
      return p.tabela === "voice_campaigns" ? [{ id: "cp1", status: "paused" }] : [];
    };
    const { result } = renderHook(() => ({ lista: useVoiceCampaigns(), criar: useCreateVoiceCampaign() }), { wrapper });
    await waitFor(() => expect(result.current.lista.isSuccess).toBe(true));
    const antes = leiturasDe("voice_campaigns");
    let erro: Error | undefined;
    await act(async () => {
      await result.current.criar
        .mutateAsync({ name: "Evento", instruction: "", phone_number_id: null, contact_ids: ["c1"], max_concurrent: 2 })
        .catch((e: Error) => { erro = e; });
    });
    expect(erro?.message).toBe("Ela ficou pausada na lista. Retome por lá.");
    expect(servidor.gravados("voice_campaigns", "delete")).toHaveLength(0);
    // O insert também passa por `select`, com a ação dele: aqui só contam as leituras da lista.
    await waitFor(() => expect(leiturasDe("voice_campaigns")).toBeGreaterThan(antes));
  });
});
