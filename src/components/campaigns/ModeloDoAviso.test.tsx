import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeloDoAviso } from "./ModeloDoAviso";

/** O modelo dos avisos e do lembrete: só o do número que manda, e só o que leva o texto inteiro. */
const banco = vi.hoisted(() => ({
  contas: [] as Record<string, unknown>[],
  modelos: undefined as { templates: unknown[] } | undefined,
  lidos: [] as unknown[][],
}));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useWhatsAppConfig", () => ({ useWhatsAppSetup: () => ({ data: { contasAtivas: banco.contas } }) }));
vi.mock("@/hooks/useMessageTemplates", () => ({
  useMessageTemplates: (...pedido: unknown[]) => {
    banco.lidos.push(pedido);
    return { data: banco.modelos, error: null, isLoading: false };
  },
}));

const conta = (id: string, provider: string, mais = {}) =>
  ({ id, provider, channel: "whatsapp", role: "ambos", is_active: true, notifications_default: false, ...mais });
const modelo = (name: string, mais = {}) =>
  ({ name, language: "pt_BR", status: "APPROVED", param_count: 1, body_text: "Aviso: {{1}}", ...mais });

function montar(valor: string | null = null) {
  const aoMudar = vi.fn();
  render(
    <MemoryRouter>
      <ModeloDoAviso id="m" valor={valor} aoMudar={aoMudar} semModelo="Nenhum" dica="A mensagem entra na variável dele." />
    </MemoryRouter>,
  );
  return aoMudar;
}

beforeEach(() => {
  banco.contas = [conta("e1", "evolution"), conta("z1", "zernio", { notifications_default: true })];
  banco.modelos = { templates: [
    modelo("aviso_crm"), modelo("sem_variavel", { param_count: 0 }), modelo("duas", { param_count: 2 }),
    modelo("ingles", { language: "en_US" }), modelo("em_revisao", { status: "PENDING" }),
  ] };
  banco.lidos = [];
});

describe("ModeloDoAviso", () => {
  it("mostra os modelos do número dos avisos, em português e com uma variável só", () => {
    const aoMudar = montar();
    expect(banco.lidos.at(-1)).toEqual([true, "z1"]);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["aviso_crm (pt_BR)", "Nenhum"]);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "aviso_crm|pt_BR" } });
    expect(aoMudar).toHaveBeenCalledWith("aviso_crm");
  });

  it("o gravado que não serve continua na lista, com o porquê", () => {
    montar("duas");
    expect(screen.getByText("Este modelo não serve aqui. Escolha um aprovado neste número, em português e com uma variável só.")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "duas (pt_BR)" })).toBeInTheDocument();
  });

  it("sem nenhum que sirva, diz o que falta", () => {
    banco.modelos = { templates: [modelo("duas", { param_count: 2 })] };
    montar();
    expect(screen.getByText(/ainda não tem modelo aprovado em português e com uma variável só/)).toBeInTheDocument();
  });

  it("pelo Evolution e sem número o texto sai como foi escrito: não aparece", () => {
    banco.contas = [conta("e1", "evolution"), conta("z1", "zernio")];
    montar();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(banco.lidos.at(-1)).toEqual([false, "e1"]);
  });
});
