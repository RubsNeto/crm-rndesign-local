import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseAoVivo"));

import { canaisAbertos, canal, zerarSupabase } from "@/test/supabaseAoVivo";
import { useAoVivo } from "./useAoVivo";

/** O tempo real de uma tela: o que chega durante uma leitura espera por ela. */
const aoMudar = vi.fn();
const aoEntrar = vi.fn();
const aoVoltar = vi.fn();
type Props = { canal: string | null; lendo: boolean };
const montar = (inicio: Props = { canal: "conversas:o1", lendo: false }) =>
  renderHook((p: Props) => useAoVivo({ ...p, tabela: "conversations", filtro: "org_id=eq.o1", aoMudar, aoEntrar, aoVoltar }), { initialProps: inicio });
const recebidas = () => aoMudar.mock.calls.map(([linha]) => linha.id);

beforeEach(() => {
  zerarSupabase();
  for (const f of [aoMudar, aoEntrar, aoVoltar]) f.mockReset();
});

describe("useAoVivo", () => {
  it("ouve só o que é da tela, e entrega a linha inteira", () => {
    montar();
    expect(canal("conversas:o1").filtro).toEqual({ event: "*", schema: "public", table: "conversations", filter: "org_id=eq.o1" });
    act(() => canal("conversas:o1").avisar({ id: "a", unread_count: 1 }));
    expect(aoMudar).toHaveBeenCalledWith({ id: "a", unread_count: 1 });
  });

  it("o que chega durante uma leitura vem depois dela, na ordem: a resposta apagaria a mudança", () => {
    const { rerender } = montar({ canal: "conversas:o1", lendo: true });
    act(() => {
      canal("conversas:o1").avisar({ id: "a" });
      canal("conversas:o1").avisar({ id: "b" });
    });
    expect(recebidas()).toEqual([]);
    rerender({ canal: "conversas:o1", lendo: false });
    expect(recebidas()).toEqual(["a", "b"]);
    rerender({ canal: "conversas:o1", lendo: true });
    rerender({ canal: "conversas:o1", lendo: false });
    expect(recebidas()).toEqual(["a", "b"]);
  });

  it("com a tela lida e o canal aberto, busca uma vez o que mudou no meio", () => {
    const { rerender } = montar({ canal: "conversas:o1", lendo: true });
    act(() => canal("conversas:o1").entrar());
    expect(aoEntrar).not.toHaveBeenCalled();
    rerender({ canal: "conversas:o1", lendo: false });
    expect(aoEntrar).toHaveBeenCalledTimes(1);
    rerender({ canal: "conversas:o1", lendo: true });
    rerender({ canal: "conversas:o1", lendo: false });
    expect(aoEntrar).toHaveBeenCalledTimes(1);
  });

  it("o canal que caiu e voltou pede para ler tudo de novo", () => {
    montar();
    act(() => canal("conversas:o1").entrar());
    expect(aoVoltar).not.toHaveBeenCalled();
    act(() => canal("conversas:o1").entrar());
    expect(aoVoltar).toHaveBeenCalledTimes(1);
  });

  it("trocar de conversa fecha o canal antigo, e o que era dele não entra na nova", () => {
    const { rerender, unmount } = montar({ canal: "mensagens:c1", lendo: true });
    const antigo = canal("mensagens:c1");
    act(() => antigo.avisar({ id: "da-c1" }));
    rerender({ canal: "mensagens:c2", lendo: true });
    expect(canaisAbertos()).toEqual([expect.stringMatching(/^mensagens:c2/)]);
    rerender({ canal: "mensagens:c2", lendo: false });
    expect(recebidas()).toEqual([]);
    // E a nova também busca o que mudou enquanto abria.
    act(() => canal("mensagens:c2").entrar());
    expect(aoEntrar).toHaveBeenCalledTimes(1);
    unmount();
    expect(canaisAbertos()).toEqual([]);
  });

  it("uma linha apagada não traz nada para mostrar", () => {
    montar();
    act(() => canal("conversas:o1").avisar());
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it("sem nada para ouvir ainda, não abre canal", () => {
    montar({ canal: null, lendo: false });
    expect(canaisAbertos()).toEqual([]);
    expect(aoEntrar).not.toHaveBeenCalled();
  });
});
