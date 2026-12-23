import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useSaveQuickReply } from "./useQuickReplies";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const cliente = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const NOVA = { shortcut: "/Preço", title: "Preço", message: "R$ 10" };

beforeEach(() => servidor.zerar());

describe("atalho repetido (CFG-17)", () => {
  it.each([["criar", NOVA, "insert"], ["editar", { id: "r1", ...NOVA }, "update"]] as const)("%s diz a mesma frase, em português", async (_nome, entrada, acao) => {
    servidor.responder = () => Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
    const { result } = renderHook(() => useSaveQuickReply(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync(entrada)).rejects.toMatchObject({ message: "Já existe uma resposta com o atalho /preço." });
    });
    expect(servidor.pedidos.map((p) => p.acao)).toEqual([acao]);
  });

  it("outro erro do banco segue como veio, para a tela trocar pelo texto dela", async () => {
    servidor.responder = () => Object.assign(new Error("permission denied"), { code: "42501" });
    const { result } = renderHook(() => useSaveQuickReply(), { wrapper });
    await act(async () => { await expect(result.current.mutateAsync({ id: "r1", ...NOVA })).rejects.toMatchObject({ code: "42501" }); });
  });
});
