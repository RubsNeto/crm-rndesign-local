import { act, render, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useContatosAoVivo, useJaExistem } from "./useContacts";

const ORG_ID = "org-1";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ profile: { org_id: ORG_ID } }),
}));

/**
 * Canal fake com a mesma regra do supabase-js: registrar `postgres_changes`
 * depois do `subscribe()` lança. Canais são indexados pelo tópico, como no
 * cliente real — é isso que fazia dois consumidores do hook colidirem.
 */
const channels = new Map<string, { subscribed: boolean }>();
const topics: string[] = [];
/** O que o banco chama a cada contato que muda. */
const avisos: (() => void)[] = [];
const rpc = vi.hoisted(() => vi.fn());

function channel(topic: string) {
  topics.push(topic);
  const existing = channels.get(topic);
  const state = existing ?? { subscribed: false };
  channels.set(topic, state);

  const api = {
    on: (_tipo: string, _filtro: unknown, avisar: () => void) => {
      avisos.push(avisar);
      if (state.subscribed) {
        throw new Error(`cannot add \`postgres_changes\` callbacks for ${topic} after \`subscribe()\`.`);
      }
      return api;
    },
    subscribe: () => {
      state.subscribed = true;
      return api;
    },
  };
  return api;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc,
    channel: (topic: string) => channel(topic),
    removeChannel: vi.fn(),
  },
}));

function Consumer() {
  useContatosAoVivo();
  return <div>pronto</div>;
}

function renderWithClient(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("useContatosAoVivo", () => {
  beforeEach(() => {
    channels.clear();
    topics.length = 0;
    avisos.length = 0;
  });

  it("dá um canal próprio a cada consumidor, para dois montados juntos não colidirem", async () => {
    // A lista e o painel de Grupos usam o hook ao mesmo tempo. Com um tópico fixo,
    // o segundo registrava `postgres_changes` no canal já inscrito pelo primeiro e quebrava.
    const { getAllByText } = renderWithClient(
      <>
        <Consumer />
        <Consumer />
      </>,
    );

    await waitFor(() => expect(getAllByText("pronto")).toHaveLength(2));

    expect(topics).toHaveLength(2);
    expect(new Set(topics).size).toBe(2);
    for (const topic of topics) {
      expect(topic).toContain(`contacts:${ORG_ID}`);
    }
  });

  describe("muitas mudanças juntas", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("uma importação de centenas de contatos faz a lista ler de novo uma vez, não centenas", () => {
      const client = new QueryClient();
      const reler = vi.spyOn(client, "invalidateQueries");
      render(<QueryClientProvider client={client}><Consumer /></QueryClientProvider>);
      act(() => {
        for (let i = 0; i < 300; i++) avisos[0]();
        vi.advanceTimersByTime(1000);
      });
      expect(reler).toHaveBeenCalledTimes(1);
      expect(reler).toHaveBeenCalledWith({ queryKey: ["contacts", ORG_ID] });
      act(() => {
        avisos[0]();
        vi.advanceTimersByTime(1000);
      });
      expect(reler).toHaveBeenCalledTimes(2);
    });
  });
});

describe("useJaExistem", () => {
  const envolver = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  );

  beforeEach(() => rpc.mockReset().mockResolvedValue({ data: [], error: null }));

  it("pergunta em partes que cabem na resposta e junta o que voltou", async () => {
    const emails = Array.from({ length: 700 }, (_, i) => `p${i}@x.com`);
    rpc.mockResolvedValueOnce({ data: [{ tipo: "email", valor: "p1@x.com" }, { tipo: "telefone", valor: "119" }], error: null });
    rpc.mockResolvedValueOnce({ data: [{ tipo: "email", valor: "p600@x.com" }], error: null });
    const { result } = renderHook(() => useJaExistem(emails, ["119", "118"]), { wrapper: envolver });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual({ emails: new Set(["p1@x.com", "p600@x.com"]), telefones: new Set(["119"]) });
    expect(rpc.mock.calls.map(([, a]) => [a.p_emails.length, a.p_telefones.length])).toEqual([[500, 2], [200, 0]]);
  });

  it("arquivo sem e-mail nem telefone não pergunta nada", () => {
    renderHook(() => useJaExistem([], []), { wrapper: envolver });
    expect(rpc).not.toHaveBeenCalled();
  });
});
