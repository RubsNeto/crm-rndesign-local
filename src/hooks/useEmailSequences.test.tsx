import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor } from "@/test/supabaseDeTeste";
import { useEnrollContacts } from "./useEmailSequences";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

async function inscrever(contactIds: string[]) {
  const cliente = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useEnrollContacts(), { wrapper });
  let saida: unknown;
  await act(async () => { saida = await result.current.mutateAsync({ sequenceId: "s1", contactIds }).catch((e) => e); });
  return saida;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i + 1}`);

beforeEach(() => servidor.zerar());

describe("inscrever na sequência de e-mails (TRV-9)", () => {
  it("quem já está nela não entra de novo, mesmo com muita gente escolhida: a conferência vai em partes", async () => {
    const jaEstao = ["c5", "c240"];
    servidor.responder = (p) =>
      p.acao === "select" ? (filtro(p, "in", "contact_id") as string[]).filter((id) => jaEstao.includes(id)).map((contact_id) => ({ contact_id })) : [];
    expect(await inscrever(ids(250))).toEqual({ enrolled: 248 });
    const partes = servidor.pedidos.filter((p) => p.acao === "select").map((p) => (filtro(p, "in", "contact_id") as string[]).length);
    expect(partes).toEqual([100, 100, 50]);
    const entraram = (servidor.gravados("email_sequence_enrollments")[0] as { contact_id: string }[]).map((l) => l.contact_id);
    expect(entraram).toHaveLength(248);
    expect(entraram).not.toEqual(expect.arrayContaining(["c5"]));
    expect(entraram).not.toEqual(expect.arrayContaining(["c240"]));
  });

  it("sem saber quem já está, não inscreve ninguém", async () => {
    servidor.responder = () => new Error("permission denied");
    expect(await inscrever(["c1"])).toMatchObject({ message: "permission denied" });
    expect(servidor.gravados("email_sequence_enrollments")).toEqual([]);
  });
});
