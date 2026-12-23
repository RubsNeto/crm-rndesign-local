// INT-21: o endereço da página cabe no código para o site (80 letras), e o repetido é dito em português.
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import { slugify, useSaveCaptureForm, type SaveCaptureFormInput } from "./useCaptureForms";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));

const FORMULARIO: SaveCaptureFormInput = {
  name: "Contato", slug: "contato", fields: [{ key: "name", label: "Nome", type: "text", required: true }],
  is_active: true, target_pipeline_id: null, target_stage_id: null, automation_id: null,
};
const COMPRIDO = `${"a".repeat(79)}-promocao`;

function salvar(dados: Partial<SaveCaptureFormInput>) {
  const cliente = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return renderHook(() => useSaveCaptureForm(), { wrapper }).result.current.mutateAsync({ ...FORMULARIO, ...dados });
}
const endereco = (acao: "insert" | "update") => servidor.gravados("capture_forms", acao).map((d) => (d as { slug: string }).slug);

beforeEach(() => servidor.zerar());

describe("INT-21: o endereço da página do formulário", () => {
  it("para em 80 letras, sem hífen no fim", () => {
    expect(slugify("Orçamento de São João!")).toBe("orcamento-de-sao-joao");
    expect(slugify("x".repeat(200))).toHaveLength(80);
    expect(slugify(COMPRIDO)).toBe("a".repeat(79));
  });

  it("o formulário novo grava o endereço cortado; o que já está no ar continua como está", async () => {
    servidor.responder = () => null;
    await salvar({ slug: COMPRIDO });
    expect(endereco("insert")).toEqual(["a".repeat(79)]);
    await salvar({ id: "f1", slug: COMPRIDO, slugAtual: COMPRIDO });
    await salvar({ id: "f1", slug: `${COMPRIDO}-nova`, slugAtual: COMPRIDO });
    expect(endereco("update")).toEqual([COMPRIDO, "a".repeat(79)]);
  });

  it.each([["novo", {}], ["editado", { id: "f1" }]])("endereço que outra empresa já usa, no %s: diz em português", async (_caso, dados) => {
    const repetido = Object.assign(new Error('duplicate key value violates unique constraint "capture_forms_slug_key"'), { code: "23505" });
    servidor.responder = (p) => (p.acao === "select" ? null : repetido);
    await expect(salvar(dados)).rejects.toThrow('Já existe um formulário com o endereço "contato".');
  });

  it("outro erro do banco passa como veio, para a tela traduzir", async () => {
    servidor.responder = (p) => (p.acao === "select" ? null : new Error("Failed to fetch"));
    await expect(salvar({})).rejects.toMatchObject({ message: "Failed to fetch" });
  });
});
