import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusDaConta } from "./StatusDaConta";

const m = vi.hoisted(() => ({
  chaves: {} as Record<string, boolean>, servicos: [] as string[][], admin: true,
  contagem: { count: 0, error: null } as { count: number | null; error: unknown },
}));

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isAdmin: m.admin }) }));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useSetupChecklist", () => ({
  useSetupChecklist: () => ({ canal: { ok: true }, ia: { ok: true }, pipeline: { ok: true } }),
}));
vi.mock("@/hooks/useEmailConnection", () => ({ useEmailConnection: () => ({ data: null }) }));
vi.mock("@/hooks/useAgenda", () => ({ useCalendarStatus: () => ({ data: null }) }));
vi.mock("@/components/settings/CredenciaisServico", () => ({
  useCredenciaisCadastradas: (servicos: string[]) => {
    m.servicos.push(servicos);
    return { data: m.chaves };
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => Promise.resolve(m.contagem) }) }) },
}));

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><StatusDaConta /></MemoryRouter>
    </QueryClientProvider>,
  );
}
async function abrir() {
  montar();
  return screen.findByTestId("status-chave-ia");
}

beforeEach(() => { m.chaves = {}; m.servicos = []; m.admin = true; m.contagem = { count: 0, error: null }; });

describe("StatusDaConta: a leitura que falha (TRV-9)", () => {
  it("diz que não carregou, em vez de \"Vazia\", e tenta de novo", async () => {
    m.contagem = { count: null, error: { message: "permission denied" } };
    montar();
    const erro = await screen.findByTestId("error-state");
    expect(erro).toHaveTextContent("Não foi possível carregar a situação da conta");
    expect(screen.queryByText(/Vazia/)).toBeNull();
    m.contagem = { count: 3, error: null };
    fireEvent.click(within(erro).getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByTestId("status-conhecimento")).toHaveTextContent("6 fatos e documentos");
  });
});

describe("StatusDaConta: Chave de IA", () => {
  it("com a chave da Anthropic", async () => {
    m.chaves = { anthropic: true };
    const item = await abrir();
    expect(item.textContent).toContain("Chave de IA");
    expect(item.textContent).toContain("Respostas pela sua chave da Anthropic");
    expect(item.getAttribute("href")).toBe("/settings/integrations?integration=ia");
  });

  it("com chave própria de outro provedor", async () => {
    m.chaves = { gemini: true };
    expect((await abrir()).textContent).toContain("Respostas pela sua chave própria");
  });

  it("sem chave", async () => {
    const item = await abrir();
    expect(item.textContent).toContain("Sem chave: a IA da plataforma responde");
  });

  it("vem logo depois de IA ativa e a consulta inclui os três provedores", async () => {
    await abrir();
    const ids = screen.getAllByRole("link").map((a) => a.getAttribute("data-testid"));
    expect(ids.indexOf("status-chave-ia")).toBe(ids.indexOf("status-ia") + 1);
    expect(m.servicos[0]).toEqual(expect.arrayContaining(["anthropic", "openai", "gemini"]));
  });
});

describe("StatusDaConta: quem é da equipe", () => {
  it("vê só o que pode abrir, com a conta certa, e o E-mail leva à caixa de entrada", async () => {
    m.admin = false;
    m.chaves = { resend: true };
    montar();
    await screen.findByTestId("ajuda-status");
    expect(screen.getAllByRole("link").map((a) => [a.getAttribute("data-testid"), a.getAttribute("href")])).toEqual([
      ["status-produtos", "/products"],
      ["status-email", "/inbox"],
      ["status-calendario", "/settings/agenda"],
      ["status-voz", "/voz"],
    ]);
    expect(screen.getByTestId("ajuda-status")).toHaveTextContent("1 de 4 prontos");
  });

  it("quem administra continua com os dez, e o E-mail leva à integração", async () => {
    await abrir();
    expect(screen.getAllByRole("link")).toHaveLength(10);
    expect(screen.getByTestId("status-email")).toHaveAttribute("href", "/settings/integrations?integration=gmail");
  });
});
