import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { useActivateTemplate, type LibraryTemplate } from "./useLibraryTemplates";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

async function ativar(category: string, content: unknown) {
  const cliente = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useActivateTemplate(), { wrapper });
  let erro: unknown;
  await act(async () => {
    await result.current.mutateAsync({ id: "m1", title: "Boas-vindas", category, content } as unknown as LibraryTemplate).catch((e) => { erro = e; });
  });
  return erro;
}

const FAQ = { faqs: [{ question: "Vocês entregam?", answer: "Sim, a {{company}} entrega." }] };
const OBJECAO = { objections: [{ objection: "Está caro", response: "Compare o que vem junto." }] };
let falha: string | null;

beforeEach(() => {
  falha = null;
  servidor.zerar();
  servidor.responder = (p) => {
    if (p.acao !== "select") return { id: "novo" };
    if (p.tabela === falha) return new Error("permission denied");
    if (p.tabela === "organizations") return { name: "Padaria Sol" };
    return p.tabela === "products" ? null : [{ order: 0 }, { order: 4 }];
  };
});

describe("ativar um modelo da biblioteca", () => {
  it.each([
    ["ai_faq", FAQ, "ai_knowledge_faqs"],
    ["ai_objection", OBJECAO, "ai_knowledge_objections"],
  ])("%s entra depois do que já existe; sem ler o que existe, não entra (TRV-9)", async (categoria, conteudo, tabela) => {
    expect(await ativar(categoria, conteudo)).toBeUndefined();
    expect(servidor.gravados(tabela)).toMatchObject([[{ order: 5 }]]);
    servidor.pedidos.length = 0;
    falha = tabela;
    expect(await ativar(categoria, conteudo)).toBeTruthy();
    expect(servidor.gravados(tabela)).toEqual([]);
  });

  it("sem ler os dados da empresa, o modelo não é gravado com {{company}} no texto", async () => {
    await ativar("ai_faq", FAQ);
    expect(servidor.gravados("ai_knowledge_faqs")).toMatchObject([[{ answer: "Sim, a Padaria Sol entrega." }]]);
    servidor.pedidos.length = 0;
    for (falha of ["organizations", "products"]) {
      expect(await ativar("ai_faq", FAQ)).toBeTruthy();
      expect(servidor.gravados("ai_knowledge_faqs")).toEqual([]);
    }
  });
});
