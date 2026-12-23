import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resumoDosVinculos, useVinculosDoContato } from "@/hooks/useVinculosDoContato";
import { filtro, servidor } from "@/test/supabaseDeTeste";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

beforeEach(() => servidor.zerar());

function contar(contato: string | null) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return renderHook(() => useVinculosDoContato(contato), { wrapper }).result;
}

describe("useVinculosDoContato", () => {
  it("conta os negócios, as reuniões que ainda vão acontecer e as mensagens que ainda não saíram", async () => {
    servidor.responder = (p) => ({ deals: 2, appointments: 1, scheduled_messages: 3 })[p.tabela];
    const result = contar("c1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ negocios: 2, reunioes: 1, mensagens: 3 });
    for (const p of servidor.pedidos) {
      expect(filtro(p, "eq", "org_id")).toBe("org-1");
      expect(filtro(p, "eq", "contact_id")).toBe("c1");
    }
    const reunioes = servidor.pedidos.find((p) => p.tabela === "appointments")!;
    expect(filtro(reunioes, "in", "status")).toEqual(["scheduled", "confirmed"]);
    expect(new Date(filtro(reunioes, "gte", "starts_at") as string).getTime()).toBeCloseTo(Date.now(), -4);
    expect(filtro(servidor.pedidos.find((p) => p.tabela === "scheduled_messages")!, "eq", "status")).toBe("pending");
  });

  it("uma contagem que falha é erro, e não zero", async () => {
    servidor.responder = (p) => (p.tabela === "appointments" ? new Error("rede") : 0);
    const result = contar("c1");
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("sem contato, não pergunta nada", () => {
    contar(null);
    expect(servidor.pedidos).toEqual([]);
  });
});

describe("resumoDosVinculos", () => {
  it("no singular e no plural, só o que existe", () => {
    expect(resumoDosVinculos({ negocios: 2, reunioes: 1, mensagens: 1 })).toBe("2 negócios, 1 reunião marcada e 1 mensagem agendada");
    expect(resumoDosVinculos({ negocios: 1, reunioes: 0, mensagens: 2 })).toBe("1 negócio e 2 mensagens agendadas");
    expect(resumoDosVinculos({ negocios: 0, reunioes: 2, mensagens: 0 })).toBe("2 reuniões marcadas");
    expect(resumoDosVinculos({ negocios: 0, reunioes: 0, mensagens: 0 })).toBe("");
  });
});
