import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A abordagem ativa: o modelo é escolhido entre os do número que começa as conversas, e cada
 * variável dele diz de onde sai. O que se grava é o que a ai-outreach lê.
 */
const banco = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  contas: [] as Record<string, unknown>[],
  modelos: undefined as { templates: unknown[] } | undefined,
  lidos: [] as unknown[][],
  gravar: vi.fn(),
}));
const parado = vi.hoisted(() => () => ({ mutateAsync: vi.fn(), isPending: false }));
const nada = vi.hoisted(() => () => null);

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/components/assistente/AssistenteContext", () => ({ useShowDaAssistente: () => ({ show: null, controleDoShow: {} }) }));
vi.mock("@/hooks/useAIConfig", async (original) => ({
  ...(await original<typeof import("@/hooks/useAIConfig")>()),
  useAIConfig: () => ({ data: banco.config, isLoading: false }),
  useUpsertAIConfig: () => ({ mutateAsync: banco.gravar, isPending: false }),
  useFAQs: () => ({ data: [] }), useObjections: () => ({ data: [] }),
  useSaveFAQ: parado, useDeleteFAQ: parado, useImportFAQs: parado,
  useSaveObjection: parado, useDeleteObjection: parado, useImportObjections: parado,
}));
vi.mock("@/hooks/useWhatsAppConfig", () => ({
  useWhatsAppSetup: () => ({ data: {
    configured: banco.contas.length > 0, provider: banco.contas[0]?.provider ?? null, contasAtivas: banco.contas,
  } }),
}));
vi.mock("@/hooks/useMessageTemplates", () => ({
  useMessageTemplates: (...pedido: unknown[]) => {
    banco.lidos.push(pedido);
    return { data: banco.modelos, isLoading: false, error: null };
  },
}));
vi.mock("@/hooks/useProducts", () => ({ useActiveProducts: () => ({ data: [] }) }));
vi.mock("@/hooks/useDeals", () => ({ useStages: () => ({ data: [] }) }));
vi.mock("@/hooks/useGenerateSystemPrompt", () => ({ useGenerateSystemPrompt: parado }));
vi.mock("@/hooks/useSetup", async (original) => ({
  ...(await original<typeof import("@/hooks/useSetup")>()),
  useOrganization: () => ({ data: null }), useUpdateOrganization: parado,
}));
vi.mock("@/hooks/useOrgApiKey", () => ({ useOrgApiKey: () => ({ data: undefined }) }));
vi.mock("@/components/library/LinkBiblioteca", () => ({ LinkBiblioteca: nada }));
vi.mock("@/components/ai/MelhorarComIA", () => ({ MelhorarComIA: nada }));

import AISettings from "./AISettings";

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const conta = (id: string, provider: string, mais = {}) =>
  ({ id, provider, channel: "whatsapp", role: "ambos", is_active: true, notifications_default: false, label: `Número ${id}`, detalhe: "", ...mais });
const BOAS_VINDAS = { name: "boas_vindas", language: "pt_BR", status: "APPROVED", param_count: 2, body_text: "Olá {{1}}, aqui é da {{2}}." };
const GRAVADA = [{ fonte: "nome", valor: "" }, { fonte: "fixo", valor: "Studio Prado" }];

const montar = () => render(<MemoryRouter initialEntries={["/settings/ia?aba=behavior"]}><AISettings /></MemoryRouter>);
const salvar = () => act(async () => { fireEvent.click(screen.getByTestId("ai-salvar")); });
const abordagemGravada = () => (banco.gravar.mock.calls[0][0] as { outreach: Record<string, unknown> }).outreach;

beforeEach(() => {
  banco.config = { is_active: true, system_prompt: "Você é a Sofia." };
  banco.contas = [conta("z1", "zernio"), conta("m1", "meta_official", { role: "passivo" })];
  banco.modelos = { templates: [BOAS_VINDAS, { ...BOAS_VINDAS, name: "em_revisao", status: "PENDING" }] };
  banco.lidos = [];
  banco.gravar.mockReset().mockResolvedValue({ semVersao: false });
  vi.mocked(toast.error).mockClear();
});

describe("abordagem ativa pelo WhatsApp oficial", () => {
  it("os modelos são os do número que começa conversa, e não os do que só responde", () => {
    montar();
    expect(banco.lidos.at(-1)).toEqual([true, "z1"]);
    expect(screen.getByText("Os modelos de Número z1, o número que começa as conversas.")).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "em_revisao (pt_BR)" })).not.toBeInTheDocument();
  });

  it("escolher o modelo abre as variáveis dele; sem o texto fixo não grava, e diz qual falta", async () => {
    montar();
    fireEvent.change(screen.getByTestId("outreach-template"), { target: { value: "boas_vindas|pt_BR" } });
    expect(screen.getByTestId("outreach-var-1-fonte")).toHaveValue("nome");
    await salvar();
    expect(banco.gravar).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Na abordagem ativa, escreva o texto da variável {{2}}.");

    fireEvent.change(screen.getByTestId("outreach-var-2-valor"), { target: { value: "Studio Prado" } });
    expect(screen.getByTestId("outreach-var-previa")).toHaveTextContent("Olá [Nome], aqui é da Studio Prado.");
    await salvar();
    expect(abordagemGravada()).toEqual({ instruction: "", template_name: "boas_vindas", template_language: "pt_BR", template_variables: GRAVADA });
  });

  it("a abordagem gravada do jeito antigo abre com as variáveis certas e o mesmo texto no lugar do que falta", () => {
    banco.config = { ...banco.config, outreach: { template_name: "boas_vindas", template_language: "pt_BR", template_params: ["nome", "empresa"] } };
    montar();
    expect(screen.getByTestId("outreach-var-1-valor")).toHaveValue("cliente");
    expect(screen.getByTestId("outreach-var-2-fonte")).toHaveValue("empresa");
    expect(screen.getByTestId("outreach-var-2-valor")).toHaveValue("sua empresa");
  });

  it("sem o texto do modelo (a leitura falhou), salvar mantém o que estava gravado", async () => {
    banco.config = { ...banco.config, outreach: { template_name: "boas_vindas", template_language: "pt_BR", template_variables: GRAVADA } };
    banco.modelos = undefined;
    montar();
    await salvar();
    expect(abordagemGravada()).toMatchObject({ template_name: "boas_vindas", template_variables: GRAVADA });
  });

  it("nenhum número começa conversa: o aviso fica no lugar da escolha", () => {
    banco.contas = [conta("m1", "meta_official", { role: "passivo" })];
    montar();
    expect(screen.getByTestId("outreach-sem-numero-ativo")).toBeInTheDocument();
    expect(screen.queryByTestId("outreach-template")).not.toBeInTheDocument();
  });
});
