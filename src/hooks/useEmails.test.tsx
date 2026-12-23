import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useContactTimeline } from "@/hooks/useContactTimeline";
import { useDealTimeline } from "@/hooks/useDealTimeline";
import { useSyncGmail } from "@/hooks/useEmailConnection";
import { useEmailThreads, useSendEmail, useThreadEmails } from "@/hooks/useEmails";
import { filtro, servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const DO_CRM = "11111111-1111-4111-8111-111111111111";

/** O banco compara `id` só com uuid: com outra coisa, recusa a consulta inteira. */
const comoOBanco = (linhas: unknown[]) => (p: PedidoDeTeste) => {
  const ou = p.filtros.find((f) => f[0] === "or")?.[1] as string | undefined;
  if (ou && /\bid\.eq\.(?![0-9a-f]{8}-)/.test(ou.replace("thread_id.eq.", ""))) return new Error("invalid input syntax for type uuid");
  return linhas;
};

beforeEach(() => {
  servidor.zerar();
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
});

describe("a conversa de e-mail", () => {
  it("a do Gmail abre: o id dela não é uuid, e o banco recusaria comparar com o `id`", async () => {
    servidor.responder = comoOBanco([{ id: "e1", thread_id: "18c2f0a1b2c3d4e5", sent_at: null, created_at: "2026-11-09T13:00:00Z" }]);
    const { result } = renderHook(() => useThreadEmails("18c2f0a1b2c3d4e5"), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(filtro(servidor.pedidos[0], "eq", "thread_id")).toBe("18c2f0a1b2c3d4e5");
  });

  it("a do CRM (sem conversa no Gmail) é achada pelo próprio id", async () => {
    servidor.responder = comoOBanco([{ id: DO_CRM, thread_id: null, sent_at: null, created_at: "2026-11-09T13:00:00Z" }]);
    const { result } = renderHook(() => useThreadEmails(DO_CRM), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(servidor.pedidos[0].filtros).toContainEqual(["or", `thread_id.eq.${DO_CRM},id.eq.${DO_CRM}`]);
  });

  it("em ordem de envio, e não da sincronização (que traz o mais novo primeiro)", async () => {
    servidor.responder = () => [
      { id: "novo", sent_at: "2026-11-09T15:00:00Z", created_at: "2026-11-10T09:00:01Z" },
      { id: "velho", sent_at: "2026-11-09T13:00:00Z", created_at: "2026-11-10T09:00:02Z" },
    ];
    const { result } = renderHook(() => useThreadEmails("t1"), { wrapper });
    await waitFor(() => expect(result.current.data?.map((e) => e.id)).toEqual(["velho", "novo"]));
  });

  it("a que estava aberta mostra o que a sincronização trouxe", async () => {
    let naCaixa = [{ id: "e1", sent_at: "2026-11-09T13:00:00Z" }];
    servidor.responder = () => naCaixa;
    servidor.chamar = () => {
      naCaixa = [...naCaixa, { id: "e2", sent_at: "2026-11-09T14:00:00Z" }];
      return { synced: 1 };
    };
    const { result } = renderHook(() => ({ conversa: useThreadEmails("t1"), sincronizar: useSyncGmail() }), { wrapper });
    await waitFor(() => expect(result.current.conversa.data).toHaveLength(1));
    await act(async () => { await result.current.sincronizar.mutateAsync(); });
    await waitFor(() => expect(result.current.conversa.data).toHaveLength(2));
  });

  it("a sincronização que parou no meio também mostra o que já entrou", async () => {
    let naCaixa = [{ id: "e1", sent_at: "2026-11-09T13:00:00Z" }];
    servidor.responder = () => naCaixa;
    servidor.chamar = () => {
      naCaixa = [...naCaixa, { id: "e2", sent_at: "2026-11-09T14:00:00Z" }];
      return new Error("caiu");
    };
    const { result } = renderHook(() => ({ conversa: useThreadEmails("t1"), sincronizar: useSyncGmail() }), { wrapper });
    await waitFor(() => expect(result.current.conversa.data).toHaveLength(1));
    await act(async () => { await result.current.sincronizar.mutateAsync().catch(() => {}); });
    await waitFor(() => expect(result.current.conversa.data).toHaveLength(2));
  });
});

describe("a lista de conversas", () => {
  const email = (id: string, thread: string | null, enviado: string, contato: string | null = null) => ({
    id, thread_id: thread, subject: id, from_email: null, sent_at: enviado, created_at: "2026-11-10T09:00:00Z",
    contact: contato ? { id: contato, first_name: contato, last_name: null } : null,
  });

  it("a mais recente primeiro, com o último e-mail de cada uma, pela data do e-mail", async () => {
    servidor.responder = () => [
      email("a1", "a", "2026-11-09T10:00:00Z", "Ana"), email("b1", "b", "2026-11-09T12:00:00Z"),
      email("a2", "a", "2026-11-09T14:00:00Z"), email("solto", null, "2026-11-08T10:00:00Z"),
    ];
    const { result } = renderHook(() => useEmailThreads(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));
    expect(result.current.data.map((c) => [c.threadId, c.latest.id, c.count])).toEqual([["a", "a2", 2], ["b", "b1", 1], ["solto", "solto", 1]]);
    // O último e-mail não está ligado ao contato, mas a conversa está.
    expect(result.current.data[0].contact?.id).toBe("Ana");
  });

  it("lê todas as páginas, sem o corpo dos e-mails", async () => {
    const muitos = Array.from({ length: 1200 }, (_, i) => email(`e${i}`, null, "2026-11-09T10:00:00Z"));
    servidor.responder = () => muitos;
    const { result } = renderHook(() => useEmailThreads(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1200));
    for (const p of servidor.pedidos) expect(p.colunas).not.toMatch(/\*|body_html/);
  });
});

describe("o e-mail no histórico", () => {
  it.each([
    ["do contato", () => useContactTimeline("c1")],
    ["do negócio", () => useDealTimeline("d1")],
  ])("%s mostra o texto, sem o estilo do modelo, e diz quando ele não saiu", async (_nome, historico) => {
    servidor.responder = (p) => p.tabela !== "emails" ? [] : [
      { id: "e1", subject: "Proposta", direction: "outbound", status: "failed", sent_at: null, created_at: "2026-11-09T14:00:00Z",
        body_html: "<style>p{color:red}</style><p>Oi, D&#39;Ávila</p><p>Segue</p>" },
      { id: "e2", subject: "", direction: "outbound", status: "sent", sent_at: "2026-11-09T13:00:00Z", created_at: "2026-11-09T13:00:00Z", body_html: null },
    ];
    const { result } = renderHook(historico, { wrapper });
    await waitFor(() => expect(result.current.data).toMatchObject([
      { title: "Proposta", meta: "Não enviado", body: "Oi, D'Ávila Segue" },
      { title: "Sem assunto", meta: "Enviado", body: null },
    ]));
    const pedido = servidor.pedidos.find((p) => p.tabela === "emails")!;
    expect(pedido.colunas).toContain("status");
  });
});

describe("enviar", () => {
  it("relê a lista, a conversa e os históricos: quem liga ao contato é o servidor", async () => {
    for (const chave of [["email-threads", "org-1"], ["thread-emails", "t1"], ["contact_timeline", "c1"], ["deal_timeline", "d1", "c1"]]) {
      cliente.setQueryData(chave, []);
    }
    const { result } = renderHook(() => useSendEmail(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ to: "ana@cliente.com", subject: "Oi", body_html: "Oi" }); });
    for (const consulta of cliente.getQueryCache().getAll()) expect(consulta.state.isInvalidated, consulta.queryHash).toBe(true);
  });
});
