import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useExcluirContatos, useMarcarComTag, useTirarTag } from "./useContatosEmLote";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

let cliente: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

async function rodar<E, S>(usar: () => { mutateAsync: (entrada: E) => Promise<S> }, entrada: E): Promise<S> {
  const { result } = renderHook(usar, { wrapper });
  let saida!: S;
  await act(async () => { saida = await result.current.mutateAsync(entrada); });
  return saida;
}

beforeEach(() => {
  servidor.zerar();
  cliente = new QueryClient();
  for (const chave of [["contacts", "org-1", "lista"], ["deals", "org-1"]]) cliente.setQueryData(chave, "lido");
});
const velha = (...chave: string[]) => cliente.getQueryState(chave)?.isInvalidated;

describe("a tag em vários contatos", () => {
  it("vai em partes que cabem na resposta, e devolve só quem ainda não tinha", async () => {
    servidor.responder = (p) => (p.dados as { contact_id: string }[]).filter((l) => l.contact_id !== "c3").map(({ contact_id }) => ({ contact_id }));
    const novos = await rodar(useMarcarComTag, { ids: ids(1200), tag: "vip" });
    expect(novos).toHaveLength(1199);
    expect(novos).not.toContain("c3");
    expect(servidor.gravados("contact_tags", "upsert").map((d) => (d as unknown[]).length)).toEqual([500, 500, 200]);
    // Quem já tinha a tag continua com ela, sem erro.
    expect(servidor.pedidos[0].opcoes).toEqual({ onConflict: "contact_id,tag_id", ignoreDuplicates: true });
    expect(velha("contacts", "org-1", "lista")).toBe(true);
  });

  it("desfazer tira a tag só dos ids recebidos", async () => {
    await rodar(useTirarTag, { ids: ids(150), tag: "vip" });
    expect(servidor.pedidos.map((p) => [p.acao, p.filtros.find((f) => f[0] === "eq"), (p.filtros.find((f) => f[0] === "in")?.[2] as string[]).length]))
      .toEqual([["delete", ["eq", "tag_id", "vip"], 100], ["delete", ["eq", "tag_id", "vip"], 50]]);
  });
});

describe("excluir vários contatos", () => {
  it("diz quem saiu: o que um colega já tirou não conta", async () => {
    servidor.responder = (p) => (p.filtros.find((f) => f[0] === "in")?.[2] as string[]).filter((id) => id !== "c7").map((id) => ({ id }));
    const fora = await rodar(useExcluirContatos, ids(130));
    expect(fora).toHaveLength(129);
    expect(servidor.pedidos).toHaveLength(2);
    expect(velha("contacts", "org-1", "lista")).toBe(true);
    expect(velha("deals", "org-1")).toBe(true);
  });

  it("parou no meio: a lista é lida de novo mesmo assim, porque uma parte já saiu", async () => {
    let vez = 0;
    servidor.responder = () => (vez++ === 0 ? [{ id: "c0" }] : new Error("sem conexão"));
    await expect(rodar(useExcluirContatos, ids(130))).rejects.toMatchObject({ message: "sem conexão" });
    expect(velha("contacts", "org-1", "lista")).toBe(true);
  });
});
