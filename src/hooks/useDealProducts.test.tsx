import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAddDealProduct } from "@/hooks/useDealProducts";
import { servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

let itens: { id: string; quantity: number; total_price: number }[];
let produto: unknown;

beforeEach(() => {
  itens = [];
  produto = { billing: "monthly" };
  servidor.zerar();
  servidor.responder = (p: PedidoDeTeste) => (p.tabela === "products" ? produto : p.tabela === "deal_products" ? itens : [{ id: "d1" }]);
});

async function adicionar(quantity: number) {
  const cliente = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useAddDealProduct(), { wrapper });
  await act(async () => { await result.current.mutateAsync({ dealId: "d1", productId: "p1", quantity, unitPrice: 200 }); });
}

describe("adicionar um produto ao negócio", () => {
  it("o que ainda não está entra com o preço e a cobrança do produto", async () => {
    await adicionar(2);
    expect(servidor.gravados("deal_products")).toEqual([
      { deal_id: "d1", product_id: "p1", quantity: 2, unit_price: 200, billing: "monthly" },
    ]);
  });

  it("o que já está soma na quantidade, sem repetir a linha nem mudar o preço combinado", async () => {
    itens = [{ id: "i1", quantity: 0.1, total_price: 20 }];
    await adicionar(0.2);
    expect(servidor.gravados("deal_products")).toEqual([]);
    expect(servidor.gravados("deal_products", "update")).toEqual([{ quantity: 0.3 }]);
    expect(servidor.pedidos.find((p) => p.acao === "update" && p.tabela === "deal_products")?.filtros).toEqual([["eq", "id", "i1"]]);
    // O valor do negócio acompanha.
    expect(servidor.gravados("deals", "update")).toHaveLength(1);
  });

  it("sem conseguir ler a cobrança do produto, não grava: a assinatura entraria como pagamento único", async () => {
    produto = new Error("rede");
    await expect(adicionar(1)).rejects.toBeTruthy();
    expect(servidor.gravados("deal_products")).toEqual([]);
  });
});
