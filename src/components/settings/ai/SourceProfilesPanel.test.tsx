import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SourceProfilesPanel } from "./SourceProfilesPanel";

/** IA › Origens: o formulário do perfil por origem. */
const banco = vi.hoisted(() => ({ contas: [] as Record<string, unknown>[], lidos: [] as unknown[][], salvar: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useAISourceProfiles", () => ({
  useAISourceProfiles: () => ({ data: [], isLoading: false, error: null }),
  useDeleteAISourceProfile: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAISourceProfile: () => ({ mutateAsync: banco.salvar, isPending: false }),
}));
vi.mock("@/hooks/useDeals", () => ({ useStages: () => ({ data: [] }) }));
vi.mock("@/hooks/useContactSources", () => ({ rotuloOrigem: (s: string) => s, useContactSources: () => ({ data: [] }) }));
vi.mock("@/hooks/useWhatsAppConfig", () => ({ useWhatsAppSetup: () => ({ data: { contasAtivas: banco.contas } }) }));
vi.mock("@/hooks/useMessageTemplates", () => ({
  useMessageTemplates: (...pedido: unknown[]) => {
    banco.lidos.push(pedido);
    return {
      data: { templates: [{ name: "do_anuncio", language: "pt_BR", status: "APPROVED", param_count: 1, body_text: "Olá {{1}}!" }] },
      isLoading: false, error: null,
    };
  },
}));
// O Select do Radix não abre no jsdom: a escolha do modelo é a do teste, com o mesmo contrato.
vi.mock("@/components/campaigns/EscolhaDoModelo", () => ({
  EscolhaDoModelo: ({ id, aoMudar }: { id: string; aoMudar: (chave: string) => void }) => (
    <button type="button" data-testid={id} onClick={() => aoMudar("do_anuncio|pt_BR")}>escolher</button>
  ),
}));

const conta = (id: string, provider: string) =>
  ({ id, provider, channel: "whatsapp", role: "ambos", is_active: true, notifications_default: false });

function abrir() {
  render(<MemoryRouter><SourceProfilesPanel /></MemoryRouter>);
  fireEvent.click(screen.getByText("Criar primeiro perfil"));
  return screen.getByRole("dialog");
}

beforeEach(() => {
  banco.contas = [];
  banco.lidos = [];
  banco.salvar.mockReset().mockResolvedValue(undefined);
});

describe("SourceProfilesPanel: o formulário", () => {
  it("o nome de cada escolha é o rótulo à vista (quem usa comando de voz acha pelo que lê)", () => {
    const janela = abrir();
    const modo = within(janela).getByRole("combobox", { name: "Como a IA age no funil" });
    const etapa = within(janela).getByRole("combobox", { name: "Etapa inicial do negócio" });
    expect(modo).toHaveAttribute("id", "sp-modo");
    expect(etapa).toHaveAttribute("id", "sp-etapa");
    expect(modo).not.toHaveAttribute("aria-label");
    expect(etapa).not.toHaveAttribute("aria-label");
  });

  it("pelo Evolution a IA escreve a abertura: a instrução, e nenhum modelo", () => {
    banco.contas = [conta("e1", "evolution"), conta("m1", "meta_official")];
    abrir();
    expect(screen.getByLabelText("Instrução da abordagem ativa")).toBeInTheDocument();
    expect(screen.queryByTestId("sp-template")).not.toBeInTheDocument();
  });

  it("pelo WhatsApp oficial, o modelo da origem vai com o idioma e as variáveis dele", async () => {
    banco.contas = [conta("m1", "meta_official")];
    const janela = abrir();
    expect(banco.lidos.at(-1)).toEqual([true, "m1"]);
    expect(screen.queryByLabelText("Instrução da abordagem ativa")).not.toBeInTheDocument();
    fireEvent.change(within(janela).getByTestId("source-profile-source"), { target: { value: "meta_ads" } });
    fireEvent.click(within(janela).getByTestId("sp-template"));
    expect(within(janela).getByTestId("sp-var-previa")).toHaveTextContent("Olá [Nome]!");
    await act(async () => { fireEvent.click(within(janela).getByTestId("source-profile-save")); });
    expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({
      source: "meta_ads", outreach_template_name: "do_anuncio", outreach_template_language: "pt_BR",
      outreach_template_variables: [{ fonte: "nome", valor: "" }],
    }));
  });

  it("sem escolher modelo, a origem segue o geral", async () => {
    banco.contas = [conta("m1", "meta_official")];
    const janela = abrir();
    fireEvent.change(within(janela).getByTestId("source-profile-source"), { target: { value: "indicacao" } });
    await act(async () => { fireEvent.click(within(janela).getByTestId("source-profile-save")); });
    expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({ outreach_template_name: null, outreach_template_variables: null }));
  });
});
