import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "o1" }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseAoVivo"));

import { canal, passo, pedidosDe, responderCom, zerarSupabase } from "@/test/supabaseAoVivo";
import type { PaginasDeConversas } from "@/lib/listaDeConversas";
import { useConversation, useMarkRead, useMessages, useUpdateConversation, type Conversation } from "./useConversations";

/** A conversa aberta e as mensagens dela, ao vivo. */
const LISTA = ["conversations", "o1", "lista", { busca: "" }];
const conversa = (id: string, extra: Partial<Conversation> = {}) =>
  ({ id, org_id: "o1", status: "ai_active", unread_count: 0, last_message_at: "2026-12-21T12:00:00+00:00", contact: { first_name: id }, ...extra }) as Conversation;
const hora = (minuto: number) => `2026-12-21T12:${String(minuto).padStart(2, "0")}:00+00:00`;
const mensagem = (id: string, minuto: number, status = "sent") => ({ id, content: id, sent_at: hora(minuto), created_at: hora(minuto), status });

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const naLista = () => cliente.getQueryData<PaginasDeConversas>(LISTA)?.pages.flatMap((p) => p.linhas);
  const porNaLista = (...linhas: Conversation[]) => cliente.setQueryData<PaginasDeConversas>(LISTA, { pages: [{ linhas, fim: true }], pageParams: [0] });
  return { cliente, wrapper, naLista, porNaLista };
}

beforeEach(() => zerarSupabase());

describe("useConversation", () => {
  it("abre na hora com o que está na lista, e confere no servidor", async () => {
    const { wrapper, porNaLista, naLista } = montar();
    porNaLista(conversa("a"), conversa("b"));
    let responder = (_c: unknown) => {};
    responderCom(() => new Promise((ok) => (responder = ok)));
    const { result } = renderHook(() => useConversation("a"), { wrapper });
    expect(result.current.data).toMatchObject({ id: "a", status: "ai_active" });
    await waitFor(() => expect(pedidosDe("conversations")).toHaveLength(1));
    await act(async () => responder([conversa("a", { status: "closed" })]));
    await waitFor(() => expect(result.current.data?.status).toBe("closed"));
    expect(naLista()?.map((c) => c.status)).toEqual(["closed", "ai_active"]);
  });

  it("a que foi para outra pessoa some da tela e da lista", async () => {
    const { wrapper, porNaLista, naLista } = montar();
    porNaLista(conversa("a"), conversa("b"));
    responderCom(() => []);
    const { result } = renderHook(() => useConversation("a"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(naLista()?.map((c) => c.id)).toEqual(["b"]);
  });

  it("a que não está na lista espera a leitura", async () => {
    const { wrapper } = montar();
    responderCom(() => [conversa("z")]);
    const { result } = renderHook(() => useConversation("z"), { wrapper });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data?.id).toBe("z"));
  });
});

describe("o que a pessoa muda na conversa", () => {
  it("assumir muda a conversa aberta e a lista, sem ler tudo de novo", async () => {
    const { cliente, wrapper, porNaLista, naLista } = montar();
    porNaLista(conversa("a"), conversa("b"));
    cliente.setQueryData(["conversation", "a"], conversa("a"));
    responderCom(() => [conversa("a", { status: "human_takeover", assigned_to: "u1" })]);
    const { result } = renderHook(() => useUpdateConversation(), { wrapper });
    await act(async () => void (await result.current.mutateAsync({ id: "a", status: "human_takeover", assigned_to: "u1" })));
    expect(cliente.getQueryData(["conversation", "a"])).toMatchObject({ status: "human_takeover" });
    expect(naLista()?.map((c) => c.status)).toEqual(["human_takeover", "ai_active"]);
    expect(pedidosDe("buscar_conversas")).toEqual([]);
  });

  it("sem linha mudada, diz que a conversa não está mais com a pessoa", async () => {
    const { wrapper } = montar();
    responderCom(() => []);
    const { result } = renderHook(() => useUpdateConversation(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "a", status: "closed" })).rejects.toThrow("Esta conversa não está mais com você.");
    });
  });

  it("marcar como lida zera o número só nela, e só grava se havia não lidas", async () => {
    const { wrapper, porNaLista, naLista } = montar();
    porNaLista(conversa("a", { unread_count: 3 }), conversa("b", { unread_count: 2 }));
    const { result } = renderHook(() => useMarkRead(), { wrapper });
    await act(async () => void (await result.current.mutateAsync("a")));
    expect(naLista()?.map((c) => c.unread_count)).toEqual([0, 2]);
    expect(passo(pedidosDe("conversations")[0], "neq")).toEqual(["unread_count", 0]);
  });
});

describe("useMessages ao vivo", () => {
  async function aberta() {
    const { cliente, wrapper } = montar();
    const tela = renderHook(() => useMessages("k1"), { wrapper });
    await waitFor(() => expect(tela.result.current.data).toBeDefined());
    const naTela = () => tela.result.current.data!.map((m) => `${m.id}:${m.status}`);
    return { cliente, naTela, ...tela };
  }
  const leituras = () => pedidosDe("conversation_messages").filter((p) => passo(p, "order"));

  it("a entrega e a leitura mudam só a mensagem delas, sem ler a conversa de novo", async () => {
    responderCom(() => [mensagem("m2", 2), mensagem("m1", 1)]);
    const { naTela } = await aberta();
    await act(async () => canal("mensagens:k1").avisar(mensagem("m1", 1, "read")));
    await waitFor(() => expect(naTela()).toEqual(["m1:read", "m2:sent"]));
    await act(async () => canal("mensagens:k1").avisar(mensagem("m3", 3)));
    await waitFor(() => expect(naTela()).toEqual(["m1:read", "m2:sent", "m3:sent"]));
    expect(leituras()).toHaveLength(1);
  });

  it("a que chega enquanto a conversa ainda está sendo lida não se perde", async () => {
    let responder = (_m: unknown) => {};
    responderCom(() => new Promise((ok) => (responder = ok)));
    const { wrapper } = montar();
    const { result } = renderHook(() => useMessages("k1"), { wrapper });
    await waitFor(() => expect(leituras()).toHaveLength(1));
    await act(async () => canal("mensagens:k1").avisar(mensagem("m9", 9)));
    await act(async () => responder([mensagem("m1", 1)]));
    await waitFor(() => expect(result.current.data?.map((m) => m.id)).toEqual(["m1", "m9"]));
  });

  it("ao abrir o canal, busca o que foi gravado depois da última lida", async () => {
    responderCom((p) => (passo(p, "gt") ? [mensagem("m2", 2)] : [mensagem("m1", 1)]));
    const { naTela } = await aberta();
    await act(async () => canal("mensagens:k1").entrar());
    await waitFor(() => expect(naTela()).toEqual(["m1:sent", "m2:sent"]));
    expect(passo(pedidosDe("conversation_messages")[1], "gt")).toEqual(["created_at", hora(1)]);
    expect(leituras()).toHaveLength(1);
  });

  it("reabrir a conversa lê de novo: o que chegou com ela fechada não foi avisado", async () => {
    responderCom(() => [mensagem("m1", 1)]);
    const { cliente, unmount } = await aberta();
    unmount();
    responderCom(() => [mensagem("m2", 2), mensagem("m1", 1)]);
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMessages("k1"), { wrapper });
    // As de antes já aparecem, e a nova entra quando a leitura termina.
    expect(result.current.data?.map((m) => m.id)).toEqual(["m1"]);
    await waitFor(() => expect(result.current.data?.map((m) => m.id)).toEqual(["m1", "m2"]));
  });

  it("depois de uma queda do canal, lê a conversa de novo", async () => {
    responderCom((p) => (passo(p, "gt") ? [] : [mensagem("m1", 1)]));
    await aberta();
    await act(async () => canal("mensagens:k1").entrar());
    expect(leituras()).toHaveLength(1);
    await act(async () => canal("mensagens:k1").entrar());
    await waitFor(() => expect(leituras()).toHaveLength(2));
  });
});
