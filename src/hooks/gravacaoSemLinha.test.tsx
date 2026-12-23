// O cliente saiu da carteira com a tela aberta: a gravação não acha a linha, e o banco não chama
// isso de erro. A tela dizia "atualizado", e o que a pessoa digitou se perdia.
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useDeleteActivity, useToggleActivityComplete, useUpdateActivity } from "./useActivities";
import { useDeleteContact, useUpdateContact } from "./useContacts";
import { useLinkConversationContact } from "./useConversations";
import { useAddDealProduct, useRemoveDealProduct, useUpdateDealProduct } from "./useDealProducts";
import { useDeleteDeal, useMoveDealStage, useUpdateDeal } from "./useDeals";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
async function rodar<T>(usar: () => { mutateAsync: (entrada: T) => Promise<unknown> }, entrada: T): Promise<string | null> {
  const { result } = renderHook(usar, { wrapper });
  let erro: string | null = null;
  await act(async () => { await result.current.mutateAsync(entrada).catch((e: Error) => { erro = e.message; }); });
  return erro;
}

/** A linha continua com a pessoa? Só o que muda ou exclui depende disso: a leitura do item já tinha sido feita. */
let comigo: boolean;
beforeEach(() => {
  servidor.zerar();
  servidor.responder = (p) => (p.acao === "update" || p.acao === "delete" ? (comigo ? [{ id: "1" }] : []) : [{ id: "1", quantity: 1, total_price: 10 }]);
});

const GRAVACOES: [string, string, () => Promise<string | null>][] = [
  ["editar o negócio", "Este negócio", () => rodar(useUpdateDeal, { id: "1", value: 10 })],
  ["mudar o negócio de etapa", "Este negócio", () => rodar(useMoveDealStage, { id: "1", stageId: "e2" })],
  ["excluir o negócio", "Este negócio", () => rodar(useDeleteDeal, "1")],
  ["somar um produto que já está no negócio", "Este negócio", () => rodar(useAddDealProduct, { dealId: "1", productId: "p", quantity: 1, unitPrice: 5 })],
  ["mudar o item do negócio", "Este negócio", () => rodar(useUpdateDealProduct, { id: "1", dealId: "1", quantity: 2 })],
  ["tirar o item do negócio", "Este negócio", () => rodar(useRemoveDealProduct, { id: "1", dealId: "1" })],
  ["editar o contato", "Este contato", () => rodar(useUpdateContact, { id: "1", phone: "11987654321" })],
  ["excluir o contato", "Este contato", () => rodar(useDeleteContact, "1")],
  ["editar a tarefa", "Esta atividade", () => rodar(useUpdateActivity, { id: "1", title: "Ligar" })],
  ["concluir a tarefa", "Esta atividade", () => rodar(useToggleActivityComplete, { id: "1", completed: true })],
  ["excluir a tarefa", "Esta atividade", () => rodar(useDeleteActivity, { id: "1" })],
  ["ligar a conversa a um contato", "Esta conversa", () => rodar(useLinkConversationContact, { id: "1", contactId: "c1" })],
];

describe("gravar no que não está mais com a pessoa", () => {
  it.each(GRAVACOES)("%s: avisa, em vez de dizer que deu certo", async (_acao, oQue, gravar) => {
    comigo = false;
    expect(await gravar()).toBe(`${oQue} não está mais com você. Recarregue a página.`);
  });
  it.each(GRAVACOES)("%s: com a linha, grava", async (_acao, _oQue, gravar) => {
    comigo = true;
    expect(await gravar()).toBeNull();
  });
});
