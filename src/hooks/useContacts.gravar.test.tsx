import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useCreateContact, useDeleteContact, useMergeContacts, useUpdateContact } from "./useContacts";
import { useFicarComOContato, usePassarContatos } from "./useListaDeContatos";
import { usePassarConversa } from "./useConversations";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

/** As telas que mostram o contato, com o que já foi lido. */
const TELAS = [["contacts", "org-1", "lista"], ["contact", "c1"], ["deals", "org-1"], ["conversations", "org-1"], ["activities", "org-1"], ["appointments", "org-1"]];
let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const velhas = () => TELAS.filter((chave) => cliente.getQueryState(chave)?.isInvalidated);

beforeEach(() => {
  servidor.zerar();
  servidor.responder = () => ({ id: "c1" });
  servidor.chamar = () => null;
  cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const chave of TELAS) cliente.setQueryData(chave, "lido");
});

async function rodar<T>(usar: () => { mutateAsync: (entrada: T) => Promise<unknown> }, entrada: T) {
  const { result } = renderHook(usar, { wrapper });
  await act(async () => void (await result.current.mutateAsync(entrada)));
}

describe("juntar contatos", () => {
  it("é uma chamada só ao banco: junta tudo ou não junta nada", async () => {
    await rodar(useMergeContacts, { keepId: "c1", mergeId: "c2" });
    expect(servidor.chamadas).toEqual([["juntar_contatos", { p_fica: "c1", p_sai: "c2" }]]);
    expect(servidor.pedidos.filter((p) => p.acao !== "rpc")).toEqual([]);
  });

  it("o motivo do banco chega à tela", async () => {
    servidor.chamar = () => new Error("Um dos contatos está com outra pessoa da equipe.");
    const { result } = renderHook(() => useMergeContacts(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ keepId: "c1", mergeId: "c2" }).then(
        () => expect.unreachable(), (e: { message: string }) => expect(e.message).toBe("Um dos contatos está com outra pessoa da equipe."));
    });
    expect(velhas()).toEqual([]);
  });
});

// O nome do contato aparece em quase toda tela: nenhuma pode ficar com o de antes.
describe("mudou o contato: toda tela que o mostra lê de novo", () => {
  it.each([
    ["criar", () => rodar(useCreateContact, { first_name: "Ana" })],
    ["editar", () => rodar(useUpdateContact, { id: "c1", first_name: "Ana" })],
    ["excluir", () => rodar(useDeleteContact, "c1")],
    ["juntar", () => rodar(useMergeContacts, { keepId: "c1", mergeId: "c2" })],
    ["passar para outra pessoa", () => rodar(usePassarContatos, { ids: ["c1"], para: "u2" })],
    ["ficar com o cliente", () => rodar(useFicarComOContato, { contato: "c1", eu: "u1" })],
    ["passar a conversa com o cliente", () => rodar(usePassarConversa, { conversationId: "conv-1", para: "u2", comOCliente: true })],
  ])("%s", async (_acao, fazer) => {
    await fazer();
    expect(velhas()).toEqual(TELAS);
  });
});
