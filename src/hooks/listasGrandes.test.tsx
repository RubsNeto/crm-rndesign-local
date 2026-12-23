import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useActivities } from "./useActivities";
import { useCompanies, useCompanyContacts, useCompanyDeals } from "./useCompanies";
import { useProductMetrics, useProducts } from "./useProducts";

/** O PostgREST corta em 1.000 linhas: a tela filtra e conta no navegador, então lê todas (VEN-18, TRV-4). */
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const LINHAS = Array.from({ length: 1203 }, (_, i) => ({ id: `l${i}` }));
type Leitura = () => { data?: unknown };

beforeEach(() => {
  servidor.zerar();
  servidor.responder = () => LINHAS;
});

describe("mais de 1.000 linhas: a lista vem inteira", () => {
  it.each<[string, Leitura]>([
    ["Empresas", () => useCompanies()],
    ["os contatos da empresa", () => useCompanyContacts("e1")],
    ["os negócios da empresa", () => useCompanyDeals("e1")],
    ["Produtos e serviços", () => useProducts()],
    ["os números dos produtos", () => useProductMetrics()],
    ["Tarefas", () => useActivities({ type: "task" })],
  ])("%s", async (_nome, usar) => {
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
    const { result } = renderHook(usar, { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const dado = result.current.data as unknown[] | Map<string, unknown>;
    expect(dado instanceof Map ? dado.size : dado.length).toBe(1203);
    // O desempate pelo id: sem ele, uma página repete ou pula linhas.
    for (const p of servidor.pedidos) expect(p.filtros.filter((f) => f[0] === "order").pop()?.[1]).toBe("id");
  });
});
