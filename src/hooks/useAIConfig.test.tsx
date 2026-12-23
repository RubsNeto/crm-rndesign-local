import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";
import { useUpsertAIConfig } from "./useAIConfig";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

type Patch = Parameters<ReturnType<typeof useUpsertAIConfig>["mutateAsync"]>[0];

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useUpsertAIConfig(), { wrapper });
  return async (patch: Patch) => {
    let resposta: unknown;
    await act(async () => { resposta = await result.current.mutateAsync(patch).catch((e: unknown) => e); });
    return resposta;
  };
}

/** O banco com o prompt "Antigo" na versão 4; `falha` escolhe o pedido que dá erro. */
const banco = (falha: (p: PedidoDeTeste) => boolean = () => false) => (p: PedidoDeTeste) => {
  if (falha(p)) return new Error("caiu a rede");
  return p.tabela === "ai_messaging_config" && p.acao === "select" ? { prompt_version: 4, system_prompt: "Antigo" } : [];
};
const versoes = () => servidor.pedidos.filter((p) => p.tabela === "ai_prompt_versions");
const configs = () => servidor.gravados("ai_messaging_config", "upsert");

beforeEach(() => servidor.zerar());

describe("useUpsertAIConfig", () => {
  it("prompt novo: a versão sobe e entra no histórico", async () => {
    servidor.responder = banco();
    expect(await montar()({ system_prompt: "Novo", versionNote: "nota" })).toEqual({ semVersao: false });
    expect(configs()).toEqual([expect.objectContaining({ system_prompt: "Novo", prompt_version: 5 })]);
    expect(versoes().map((p) => p.dados)).toEqual([{ org_id: "org-1", version: 5, system_prompt: "Novo", notes: "nota", created_by: "u1" }]);
  });

  it("a versão não entra no histórico: a configuração fica salva, e quem chamou fica sabendo (CFG-24)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    servidor.responder = banco((p) => p.tabela === "ai_prompt_versions");
    expect(await montar()({ system_prompt: "Novo" })).toEqual({ semVersao: true });
    expect(configs()).toHaveLength(1);
  });

  it("salvar de novo com o mesmo prompt completa a versão que faltou, sem subir o número nem repetir a que existe", async () => {
    servidor.responder = banco();
    await montar()({ system_prompt: "Antigo" });
    expect(configs()[0]).not.toHaveProperty("prompt_version");
    expect(versoes()).toEqual([expect.objectContaining({
      acao: "upsert", dados: expect.objectContaining({ version: 4, system_prompt: "Antigo" }), opcoes: { onConflict: "org_id,version", ignoreDuplicates: true },
    })]);
  });

  it("sem prompt no que foi salvo (o liga e desliga), o histórico não muda", async () => {
    servidor.responder = banco();
    expect(await montar()({ is_active: false })).toEqual({ semVersao: false });
    expect(configs()).toEqual([expect.objectContaining({ is_active: false })]);
    expect(versoes()).toEqual([]);
  });

  it("sem conseguir ler a versão de hoje, não grava nada: a contagem voltaria para 1", async () => {
    servidor.responder = banco((p) => p.acao === "select");
    expect(await montar()({ system_prompt: "Novo" })).toMatchObject({ message: "caiu a rede" });
    expect(configs()).toEqual([]);
    expect(versoes()).toEqual([]);
  });
});
