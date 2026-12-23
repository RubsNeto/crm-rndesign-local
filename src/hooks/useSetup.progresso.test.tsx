import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useSetupProgress } from "./useSetup";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const ler = () => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return renderHook(() => useSetupProgress(), { wrapper }).result;
};

beforeEach(() => servidor.zerar());

describe("useSetupProgress", () => {
  it("sem linha ainda, cria a do começo", async () => {
    servidor.responder = (p) => (p.acao === "insert" ? { ...(p.dados as object), id: "p1" } : null);
    const lido = ler();
    await waitFor(() => expect(lido.current.data).toMatchObject({ id: "p1", completed_steps: [], current_step: "dados" }));
  });

  it("a leitura que falhou não é \"sem linha\": o erro chega à tela, e nada é criado por cima (ENT-6)", async () => {
    servidor.responder = (p) => (p.acao === "select" ? new Error("caiu a rede") : p.dados);
    const lido = ler();
    await waitFor(() => expect(lido.current.error).toMatchObject({ message: "caiu a rede" }));
    expect(servidor.gravados("setup_progress")).toEqual([]);
  });
});
