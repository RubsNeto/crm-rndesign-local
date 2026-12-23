import { act, renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversation, Message } from "@/hooks/useConversations";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "o1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseAoVivo"));
vi.mock("@/lib/via", () => ({ viaValor: vi.fn() }));

import { passo, pedidosDe, responderCom, supabase, zerarSupabase } from "@/test/supabaseAoVivo";
import { useEnvios } from "./useEnvios";

/** O que a pessoa manda: aparece na hora, sai uma por vez e nunca em dobro. */
const { invoke } = supabase.functions;
const gravada = (id: string, extra: Partial<Message> = {}) => ({ id, content: id, status: "sent", sent_at: "2026-12-21T12:00:00+00:00", ...extra }) as Message;
/** Cada conversa tem a sua fila, que é do app inteiro: um id por teste. */
let n = 0;

function montar(provider: Conversation["provider"] = "evolution") {
  const id = `c${++n}`;
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  cliente.setQueryData(["messages", id], []);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const tela = renderHook(() => useEnvios({ id, org_id: "o1", provider }), { wrapper });
  return { id, naConversa: () => cliente.getQueryData<Message[]>(["messages", id])!, ...tela };
}
const corpoDe = (chamada: number) => invoke.mock.calls[chamada][1].body as { conversation_id: string; content: string; envio_id: string };
/** O servidor respondeu 400 e devolveu a mensagem que ficou na conversa, com o motivo. */
const recusa = (motivo: string, mensagem?: Message) =>
  ({ data: null, error: new FunctionsHttpError(new Response(JSON.stringify({ error: motivo, mensagem }), { status: 400 })) });

beforeEach(() => {
  zerarSupabase();
  invoke.mockImplementation(async (_fn: string, { body }: { body: { envio_id: string } }) => ({ data: { ok: true, mensagem: gravada(body.envio_id) }, error: null }));
});
afterEach(() => onlineManager.setOnline(true));

describe("useEnvios", () => {
  it("aparece na hora, e o id da tela é o que o servidor grava", async () => {
    let responder = (_r: unknown) => {};
    invoke.mockImplementation(() => new Promise((ok) => (responder = ok)));
    const { id, result, naConversa } = montar();
    act(() => result.current.enviar("Bom dia!", false));
    await waitFor(() => expect(result.current.envios).toMatchObject([{ texto: "Bom dia!", nota: false, falha: null }]));
    const doEnvio = result.current.envios[0].id;
    expect(invoke.mock.calls[0][0]).toBe("evolution-send-message");
    expect(corpoDe(0)).toEqual({ conversation_id: id, content: "Bom dia!", envio_id: doEnvio });
    await act(async () => responder({ data: { ok: true, mensagem: gravada(doEnvio) }, error: null }));
    await waitFor(() => expect(result.current.envios).toEqual([]));
    expect(naConversa().map((m) => m.id)).toEqual([doEnvio]);
  });

  it.each([["zernio", "zernio-send-message"], ["meta_official", "meta-send-message"]] as const)("pelo %s, chama a função dele", async (provider, fn) => {
    const { result } = montar(provider);
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(invoke.mock.calls[0]?.[0]).toBe(fn));
  });

  it("duas seguidas saem na ordem: a segunda só vai depois da primeira", async () => {
    const respostas: ((r: unknown) => void)[] = [];
    invoke.mockImplementation(() => new Promise((ok) => respostas.push(ok)));
    const { result } = montar();
    act(() => {
      result.current.enviar("Primeira", false);
      result.current.enviar("Segunda", false);
    });
    await waitFor(() => expect(result.current.envios.map((e) => e.texto)).toEqual(["Primeira", "Segunda"]));
    expect(invoke).toHaveBeenCalledTimes(1);
    await act(async () => respostas[0]({ data: { ok: true, mensagem: gravada("1") }, error: null }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    expect(corpoDe(1).content).toBe("Segunda");
    await act(async () => respostas[1]({ data: { ok: true, mensagem: gravada("2") }, error: null }));
  });

  it("uma que falha não segura a seguinte", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error("Failed to fetch") });
    const { result, naConversa } = montar();
    act(() => {
      result.current.enviar("Primeira", false);
      result.current.enviar("Segunda", false);
    });
    await waitFor(() => expect(naConversa()).toHaveLength(1));
    expect(result.current.envios).toMatchObject([{ texto: "Primeira", falha: "Não foi possível falar com o servidor. Confira a sua conexão e tente de novo." }]);
  });

  it("a que o provedor recusou entra na conversa com o motivo", async () => {
    invoke.mockImplementation(async (_fn: string, { body }: { body: { envio_id: string } }) =>
      recusa("Este número não tem WhatsApp.", gravada(body.envio_id, { status: "failed", erro_do_envio: "Este número não tem WhatsApp." })));
    const { result, naConversa } = montar();
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(naConversa()).toMatchObject([{ status: "failed", erro_do_envio: "Este número não tem WhatsApp." }]));
    // Fica também na lista dos envios, com o mesmo id: a conversa mostra uma só.
    expect(result.current.envios).toMatchObject([{ id: naConversa()[0].id, falha: "Este número não tem WhatsApp." }]);
  });

  it("tentar de novo usa o mesmo id: se a primeira já tinha saído, o servidor não manda outra", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error("Failed to fetch") });
    const { result, naConversa } = montar();
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(result.current.envios[0]?.falha).toBeTruthy());
    const primeira = result.current.envios[0];
    act(() => result.current.tentarDeNovo(primeira));
    await waitFor(() => expect(naConversa()).toHaveLength(1));
    expect(corpoDe(1)).toEqual(corpoDe(0));
    expect(corpoDe(1).envio_id).toBe(primeira.id);
    await waitFor(() => expect(result.current.envios).toEqual([]));
  });

  it("a que não chegou ao servidor pode ser apagada", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: new Error("Failed to fetch") });
    const { result } = montar();
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(result.current.envios[0]?.falha).toBeTruthy());
    act(() => result.current.apagar(result.current.envios[0].id));
    await waitFor(() => expect(result.current.envios).toEqual([]));
  });

  it("sem internet, espera e sai quando a conexão volta", async () => {
    onlineManager.setOnline(false);
    const { result, naConversa } = montar();
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(result.current.envios).toMatchObject([{ texto: "Oi", falha: null, semInternet: true }]));
    expect(invoke).not.toHaveBeenCalled();
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(naConversa()).toHaveLength(1));
    expect(result.current.envios).toEqual([]);
  });

  it("a nota interna fica no CRM, com o autor, e não vai para o cliente", async () => {
    responderCom((p) => (p.de === "conversation_messages" ? [{ ...(passo(p, "insert")![0] as object), sent_at: "2026-12-21T12:00:00+00:00" }] : []));
    const { id, result, naConversa } = montar();
    act(() => result.current.enviar("Pediu desconto", true));
    await waitFor(() => expect(naConversa()).toMatchObject([{ conversation_id: id, content: "Pediu desconto", is_internal_note: true, sent_by: "u1" }]));
    expect(invoke).not.toHaveBeenCalled();
    // Nota não assume a conversa: nada nela muda.
    expect(pedidosDe("conversations")).toEqual([]);
  });

  it("a nota que já tinha entrado, e só a resposta se perdeu, não vira erro", async () => {
    responderCom((p) => (p.de === "conversation_messages" ? Object.assign(new Error("duplicate key"), { code: "23505" }) : []));
    const { result } = montar();
    act(() => result.current.enviar("Pediu desconto", true));
    await waitFor(() => expect(pedidosDe("conversation_messages")).toHaveLength(1));
    await waitFor(() => expect(result.current.envios).toEqual([]));
  });

  it("quem responde assume a conversa: a tela a relê", async () => {
    const { id, result } = montar();
    act(() => result.current.enviar("Oi", false));
    await waitFor(() => expect(pedidosDe("conversations").map((p) => passo(p, "eq"))).toEqual([["id", id]]));
  });
});
