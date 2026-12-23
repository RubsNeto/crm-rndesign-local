import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Campaign } from "@/hooks/useCampaigns";
import type { Salvo } from "@/hooks/useResultadoNaLista";
import { formatDateTime, quandoComHora } from "@/lib/format";

/**
 * Configurações › Campanhas: o bloqueio sem provedor oficial (compacto, sem travessão), as
 * partes num seletor com o `?tab=` de hoje, a lista na Tabela com a ação da vez à vista
 * (disparar, pausar ou continuar), o cancelar e o excluir no menu da linha, a gaveta pelo
 * `?campanha=` e as falhas de leitura com o `error-state`. A janela, a gaveta e a aba de
 * modelos são de mentira.
 */

const OFICIAL = {
  temProvedorOficial: true,
  contasAtivas: [{ id: "n1", provider: "meta_official", channel: "whatsapp", role: "ativo", is_active: true, label: "Vendas", detalhe: "" }],
};
const SEM_OFICIAL = { temProvedorOficial: false, contasAtivas: [] };
const banco = vi.hoisted(() => ({
  setup: null as Record<string, unknown> | null | undefined,
  erroDoCanal: null as unknown,
  lerCanal: vi.fn(),
  campanhas: [] as unknown[] | undefined,
  erroDaLista: null as unknown,
  lerLista: vi.fn(),
  carregandoLista: false,
  disparar: vi.fn(),
  pausar: vi.fn(),
  cancelar: vi.fn(),
  excluir: vi.fn(),
  janela: null as null | { open: boolean; aoSalvar?: (s: Salvo) => void; contas: unknown[] },
}));
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("sonner", () => ({ toast: avisos }));
vi.mock("@/hooks/useWhatsAppConfig", () => ({
  useWhatsAppSetup: () => ({ data: banco.setup, isLoading: false, error: banco.erroDoCanal, refetch: banco.lerCanal }),
}));
vi.mock("@/hooks/useCampaigns", () => ({
  CAMPAIGN_STATUS_LABEL: {
    draft: "Rascunho", scheduled: "Agendada", sending: "Enviando", paused: "Pausada", completed: "Concluída", cancelled: "Cancelada",
  },
  useCampaigns: () => ({
    data: banco.campanhas, isLoading: banco.carregandoLista, dataUpdatedAt: 1, error: banco.erroDaLista, refetch: banco.lerLista,
  }),
  useSendCampaign: () => ({ mutateAsync: banco.disparar, isPending: false }),
  usePauseCampaign: () => ({ mutateAsync: banco.pausar, isPending: false }),
  useCancelCampaign: () => ({ mutateAsync: banco.cancelar, isPending: false }),
  useDeleteCampaign: () => ({ mutateAsync: banco.excluir, isPending: false }),
}));
// A janela de mentira guarda o que recebe.
vi.mock("@/components/campaigns/CampaignFormDialog", () => ({
  CampaignFormDialog: (p: { open: boolean; aoSalvar?: (s: Salvo) => void; contas: unknown[] }) => {
    banco.janela = p;
    return <div data-testid="janela-campanha" data-aberta={String(p.open)} />;
  },
}));
vi.mock("@/components/campaigns/CampaignDrawer", () => ({
  CampaignDrawer: ({ campanha, por, acao, aoFechar }: {
    campanha: Campaign | null; por: (c: Campaign) => string; acao: (c: Campaign) => ReactNode; aoFechar: () => void;
  }) => campanha && (
    <div data-testid="gaveta">
      <h2>{campanha.name}</h2>
      <p>{por(campanha)}</p>
      {acao(campanha)}
      <button onClick={aoFechar}>Fechar a gaveta</button>
    </div>
  ),
}));
vi.mock("@/components/campaigns/TemplatesTab", () => ({
  TemplatesTab: () => <div data-testid="aba-modelos" />,
}));

import CampaignsPage from "./CampaignsPage";

const campanha = (id: string, name: string, extra: Partial<Campaign> = {}) =>
  ({
    id, name, channel: "whatsapp", provider: "meta_official", status: "draft",
    channel_account_id: null, total_recipients: 12, sent_count: 0, scheduled_at: null, started_at: null, ...extra,
  }) as Campaign;

function Endereco() {
  const { search } = useLocation();
  return <output data-testid="endereco">{search}</output>;
}

const tela = (inicio = "/settings/campaigns") => (
  <MemoryRouter initialEntries={[inicio]}>
    <CampaignsPage />
    <Endereco />
  </MemoryRouter>
);

async function escolherNoMenu(rotuloDoMenu: string, item: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: rotuloDoMenu }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

async function itensDoMenu(rotuloDoMenu: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: rotuloDoMenu }), { key: "Enter" });
  return (await screen.findAllByRole("menuitem")).map((i) => i.textContent);
}

// A Tabela vira lista abaixo de 900 px: o celular é a consulta que casa.
const matchMediaOriginal = window.matchMedia;
function noCelular() {
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 899px)",
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

beforeEach(() => {
  banco.setup = OFICIAL;
  banco.erroDoCanal = null;
  banco.lerCanal = vi.fn();
  banco.campanhas = [campanha("c1", "Black Friday"), campanha("c2", "Natal", { status: "completed", sent_count: 12 })];
  banco.erroDaLista = null;
  banco.lerLista = vi.fn();
  banco.carregandoLista = false;
  banco.disparar = vi.fn().mockResolvedValue(undefined);
  banco.pausar = vi.fn().mockResolvedValue(undefined);
  banco.cancelar = vi.fn().mockResolvedValue(undefined);
  banco.excluir = vi.fn().mockResolvedValue(undefined);
  banco.janela = null;
  avisos.success.mockReset();
  avisos.error.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

describe("CampaignsPage: sem provedor oficial", () => {
  beforeEach(() => {
    banco.setup = SEM_OFICIAL;
    banco.campanhas = [];
  });

  it("mostra o bloqueio sem travessão, com o porquê e o link para os canais", () => {
    render(tela());
    const bloqueio = screen.getByTestId("campaigns-blocked");
    expect(within(bloqueio).getByRole("heading", { name: "Campanhas exigem um provedor oficial" })).toBeInTheDocument();
    expect(bloqueio.textContent).toContain("Evolution");
    expect(bloqueio.textContent).not.toMatch(/[–—]/);
    expect(screen.getByTestId("campaigns-blocked-link")).toHaveAttribute("href", "/settings/canais");
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("o bloqueio é compacto, sem o esboço das linhas: não parece uma lista carregando", () => {
    render(tela());
    const bloqueio = screen.getByTestId("campaigns-blocked");
    expect(bloqueio.querySelector("[data-forma]")).toBeNull();
    expect(bloqueio.firstElementChild?.className).toMatch(/compacto/);
  });

  // O número oficial saiu do ar ou foi trocado: o que já foi feito não pode sumir junto.
  it("quem já fez campanhas continua vendo a lista", () => {
    banco.campanhas = [campanha("c2", "Natal", { status: "completed" })];
    render(tela());
    expect(screen.queryByTestId("campaigns-blocked")).not.toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Campanhas" })).toHaveTextContent("Natal");
  });

  it("enquanto a lista não chega, espera: o bloqueio não pisca para quem tem campanhas", () => {
    banco.campanhas = undefined;
    banco.carregandoLista = true;
    render(tela());
    expect(screen.queryByTestId("campaigns-blocked")).not.toBeInTheDocument();
    expect(screen.getByText("Carregando as campanhas")).toBeInTheDocument();
  });
});

describe("CampaignsPage: a falha ao ler", () => {
  it("os canais: o Aviso de erro com o tentar de novo, e não o bloqueio", () => {
    banco.setup = undefined;
    banco.erroDoCanal = new Error("Sem conexão.");
    render(tela());
    const erro = screen.getByTestId("error-state");
    expect(within(erro).getByRole("alert")).toHaveTextContent("Não foi possível carregar os canais");
    expect(erro).toHaveTextContent("Sem conexão.");
    expect(screen.queryByTestId("campaigns-blocked")).not.toBeInTheDocument();
    fireEvent.click(within(erro).getByRole("button", { name: "Tentar de novo" }));
    expect(banco.lerCanal).toHaveBeenCalled();
  });

  it("a lista: o Aviso de erro com o tentar de novo, e não 'Nenhuma campanha ainda'", () => {
    banco.campanhas = undefined;
    banco.erroDaLista = new Error("Sem conexão.");
    render(tela());
    const erro = within(screen.getByTestId("campanhas-lista")).getByTestId("error-state");
    expect(within(erro).getByRole("alert")).toHaveTextContent("Não foi possível carregar as campanhas");
    expect(screen.queryByRole("heading", { name: "Nenhuma campanha ainda" })).not.toBeInTheDocument();
    // Criar não depende da lista: o botão segue no topo da seção.
    expect(screen.getByTestId("campanha-nova")).toBeInTheDocument();
    fireEvent.click(within(erro).getByRole("button", { name: "Tentar de novo" }));
    expect(banco.lerLista).toHaveBeenCalled();
  });
});

describe("CampaignsPage: as partes no seletor, com o ?tab= de hoje", () => {
  it("abre em Campanhas; Modelos escreve ?tab=templates no endereço", async () => {
    render(tela());
    const grupo = screen.getByRole("radiogroup", { name: "Partes das campanhas" });
    expect(within(grupo).getByRole("radio", { name: "Campanhas" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    fireEvent.click(within(grupo).getByRole("radio", { name: "Modelos" }));
    await waitFor(() => expect(screen.getByTestId("endereco").textContent).toBe("?tab=templates"));
    expect(screen.getByTestId("aba-modelos")).toBeInTheDocument();
    expect(screen.queryByTestId("campanhas-lista")).not.toBeInTheDocument();
  });

  it("?tab=templates abre direto em Modelos; voltar a Campanhas tira o parâmetro", async () => {
    render(tela("/settings/campaigns?tab=templates"));
    expect(screen.getByRole("radio", { name: "Modelos" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("aba-modelos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Campanhas" }));
    await waitFor(() => expect(screen.getByTestId("endereco").textContent).toBe(""));
    expect(screen.getByTestId("campanhas-lista")).toBeInTheDocument();
  });
});

describe("CampaignsPage: a lista", () => {
  it("o h2 da seção é 'Suas campanhas': o h1 e a opção do seletor já dizem 'Campanhas'", () => {
    render(tela());
    expect(screen.getByRole("heading", { level: 2, name: "Suas campanhas" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Campanhas" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Campanhas" })).toBeInTheDocument();
  });

  it("as campanhas na Tabela, com a situação em texto; só a que pode disparar tem o Disparar", () => {
    render(tela());
    const tabela = screen.getByRole("table", { name: "Campanhas" });
    expect(within(tabela).getAllByTestId("campanha-linha")).toHaveLength(2);
    expect(within(tabela).getByText("Rascunho")).toBeInTheDocument();
    expect(within(tabela).getByText("Concluída")).toBeInTheDocument();
    const disparar = screen.getByRole("button", { name: "Disparar a campanha Black Friday" });
    expect(disparar).toHaveTextContent("Disparar");
    // Numa coluna interativa: o clique no botão não conta como clique na linha.
    expect(disparar.closest("td")).toHaveAttribute("data-coluna", "disparar");
    expect(screen.queryByRole("button", { name: "Disparar a campanha Natal" })).not.toBeInTheDocument();
  });

  it("sob o canal, o número por onde ela sai (ou o provedor, se ele não está mais ligado)", () => {
    banco.campanhas = [campanha("c1", "Black Friday", { channel_account_id: "n1" }), campanha("c2", "Natal", { channel_account_id: "outro" })];
    render(tela());
    const [primeira, segunda] = screen.getAllByTestId("campanha-linha");
    const numero = within(primeira).getByText("Vendas");
    expect(numero.className).toMatch(/celulaApoio/);
    expect(numero.className).not.toMatch(/textoDoModelo/);
    expect(within(segunda).getByText("API Oficial (Meta)")).toBeInTheDocument();
  });

  it("o envio agendado na data das listas (o dia de Brasília); sem agendamento, Manual", () => {
    const agendada = "2026-03-05T17:30:00Z";
    banco.campanhas = [campanha("c1", "Black Friday", { status: "scheduled", scheduled_at: agendada }), campanha("c2", "Natal")];
    render(tela());
    const [primeira, segunda] = screen.getAllByTestId("campanha-linha");
    const envio = primeira.querySelector("td[data-coluna='agendamento']");
    expect(envio).toHaveTextContent(quandoComHora(agendada));
    expect(envio?.textContent).not.toBe(formatDateTime(agendada));
    expect(segunda.querySelector("td[data-coluna='agendamento']")).toHaveTextContent("Manual");
  });

  it("depois que começou, o envio mostra quando ela saiu", () => {
    const saiu = "2026-03-06T12:00:00Z";
    banco.campanhas = [campanha("c1", "Black Friday", { status: "completed", scheduled_at: "2026-03-05T17:30:00Z", started_at: saiu })];
    render(tela());
    expect(screen.getByTestId("campanha-linha").querySelector("td[data-coluna='agendamento']")).toHaveTextContent(quandoComHora(saiu));
  });

  it("'Nova campanha' abre a janela; a campanha criada não ganha aviso de sucesso", () => {
    render(tela());
    fireEvent.click(screen.getByRole("button", { name: "Nova campanha" }));
    expect(screen.getByTestId("janela-campanha")).toHaveAttribute("data-aberta", "true");
    // A página passa o aoSalvar: a janela destaca a linha em vez de avisar.
    expect(typeof banco.janela?.aoSalvar).toBe("function");
  });

  it("a janela recebe as contas ligadas da empresa", () => {
    render(tela());
    expect(banco.janela!.contas).toBe(OFICIAL.contasAtivas);
  });

  it("sem campanhas: o vazio ensina e cria a primeira", () => {
    banco.campanhas = [];
    render(tela());
    expect(screen.getByRole("heading", { name: "Nenhuma campanha ainda" })).toBeInTheDocument();
    // Uma ação principal por tela: a do topo recua.
    expect(screen.getByTestId("campanha-nova")).toHaveAttribute("data-variante", "contorno");
    fireEvent.click(screen.getByRole("button", { name: "Criar a primeira campanha" }));
    expect(screen.getByTestId("janela-campanha")).toHaveAttribute("data-aberta", "true");
  });

  it("no celular, o Disparar fica no lado do item, sob a situação", () => {
    noCelular();
    render(tela());
    const lista = screen.getByRole("list", { name: "Campanhas" });
    const disparar = within(lista).getByRole("button", { name: "Disparar a campanha Black Friday" });
    const lado = disparar.closest("[class*='ladoDaLinha']") as HTMLElement;
    expect(lado).not.toBeNull();
    expect(within(lado).getByText("Rascunho")).toBeInTheDocument();
    fireEvent.click(disparar);
    expect(screen.getByTestId("campanha-disparar-confirmar")).toBeInTheDocument();
  });
});

describe("CampaignsPage: disparar e cancelar pedem confirmação", () => {
  it("o Disparar da linha abre a pergunta, que diz quantos recebem; Voltar não dispara", async () => {
    render(tela());
    fireEvent.click(screen.getByRole("button", { name: "Disparar a campanha Black Friday" }));
    const pergunta = await screen.findByTestId("campanha-disparar-confirmar");
    expect(within(pergunta).getByText("Disparar a campanha Black Friday?")).toBeInTheDocument();
    expect(pergunta.textContent).toContain("12 destinatários");
    fireEvent.click(within(pergunta).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByTestId("campanha-disparar-confirmar")).not.toBeInTheDocument());
    expect(banco.disparar).not.toHaveBeenCalled();
  });

  // O rascunho só sai se alguém disparar: cancelar e excluir seriam a mesma coisa.
  it.each([
    ["draft", ["Excluir campanha"]],
    ["scheduled", ["Cancelar campanha", "Excluir campanha"]],
    ["sending", ["Cancelar campanha"]],
    ["paused", ["Cancelar campanha", "Excluir campanha"]],
    ["completed", ["Excluir campanha"]],
    ["cancelled", ["Excluir campanha"]],
  ])("o menu de uma campanha %s", async (status, itens) => {
    banco.campanhas = [campanha("c1", "Black Friday", { status })];
    render(tela());
    expect(await itensDoMenu("Ações para Black Friday")).toEqual(itens);
  });

  it("Disparar confirmado: dispara sem aviso de sucesso (a situação muda na lista)", async () => {
    render(tela());
    fireEvent.click(screen.getByTestId("campanha-disparar"));
    await act(async () => {
      fireEvent.click(await screen.findByTestId("campanha-disparar-confirmar-sim"));
    });
    expect(banco.disparar).toHaveBeenCalledWith("c1");
    await waitFor(() => expect(screen.queryByTestId("campanha-disparar-confirmar")).not.toBeInTheDocument());
    expect(avisos.success).not.toHaveBeenCalled();
  });

  it("Disparar que falha: avisa o erro e a pergunta fica aberta", async () => {
    banco.disparar = vi.fn().mockRejectedValue(new Error("Sem saldo no provedor."));
    render(tela());
    fireEvent.click(screen.getByTestId("campanha-disparar"));
    await act(async () => {
      fireEvent.click(await screen.findByTestId("campanha-disparar-confirmar-sim"));
    });
    expect(avisos.error).toHaveBeenCalledWith("Sem saldo no provedor.");
    expect(screen.getByTestId("campanha-disparar-confirmar")).toBeInTheDocument();
  });

  it("Cancelar campanha: pergunta antes e cancela só no confirmar", async () => {
    banco.campanhas = [campanha("c1", "Black Friday", { status: "scheduled" })];
    render(tela());
    await escolherNoMenu("Ações para Black Friday", "Cancelar campanha");
    const pergunta = await screen.findByTestId("campanha-cancelar-confirmar");
    expect(within(pergunta).getByText("Cancelar a campanha Black Friday?")).toBeInTheDocument();
    expect(pergunta).toHaveTextContent("Ela não será enviada, nem no horário agendado.");
    expect(banco.cancelar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId("campanha-cancelar-confirmar-sim"));
    });
    expect(banco.cancelar).toHaveBeenCalledWith("c1");
    expect(avisos.success).not.toHaveBeenCalled();
  });

  it("cancelar no meio diz que o que já saiu não volta", async () => {
    banco.campanhas = [campanha("c1", "Black Friday", { status: "sending" })];
    render(tela());
    await escolherNoMenu("Ações para Black Friday", "Cancelar campanha");
    expect(await screen.findByTestId("campanha-cancelar-confirmar")).toHaveTextContent("Quem ainda não recebeu não vai receber mais. O que já saiu não volta.");
  });

  it("Excluir campanha: pergunta antes, diz o que some, e a falha mantém a pergunta aberta", async () => {
    banco.campanhas = [campanha("c1", "Black Friday", { status: "completed", started_at: "2026-12-01T12:00:00Z" })];
    banco.excluir = vi.fn().mockRejectedValueOnce(new Error("Sem conexão.")).mockResolvedValue(undefined);
    render(tela());
    await escolherNoMenu("Ações para Black Friday", "Excluir campanha");
    const pergunta = await screen.findByTestId("campanha-excluir-confirmar");
    expect(pergunta).toHaveTextContent("As mensagens que já saíram continuam nas conversas.");
    expect(banco.excluir).not.toHaveBeenCalled();
    const sim = async () => {
      await act(async () => {
        fireEvent.click(screen.getByTestId("campanha-excluir-confirmar-sim"));
      });
    };
    await sim();
    expect(avisos.error).toHaveBeenCalledWith("Sem conexão.");
    expect(screen.getByTestId("campanha-excluir-confirmar")).toBeInTheDocument();
    await sim();
    expect(banco.excluir).toHaveBeenLastCalledWith("c1");
    await waitFor(() => expect(screen.queryByTestId("campanha-excluir-confirmar")).not.toBeInTheDocument());
  });
});

describe("CampaignsPage: pausar, continuar e abrir", () => {
  it("saindo, pausa na hora; pausada, continua na hora: um desfaz o outro, então não perguntam", async () => {
    banco.campanhas = [campanha("c1", "Black Friday", { status: "sending" }), campanha("c2", "Natal", { status: "paused" })];
    render(tela());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Pausar a campanha Black Friday" }));
    });
    expect(banco.pausar).toHaveBeenCalledWith("c1");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Continuar a campanha Natal" }));
    });
    expect(banco.disparar).toHaveBeenCalledWith("c2");
    expect(avisos.success).not.toHaveBeenCalled();
  });

  it("pausar que falha avisa o motivo", async () => {
    banco.campanhas = [campanha("c1", "Black Friday", { status: "sending" })];
    banco.pausar = vi.fn().mockRejectedValue(new Error("Esta campanha já terminou de enviar."));
    render(tela());
    await act(async () => {
      fireEvent.click(screen.getByTestId("campanha-pausar"));
    });
    expect(avisos.error).toHaveBeenCalledWith("Esta campanha já terminou de enviar.");
  });

  it("clicar na linha abre a gaveta, com a ação da vez, e o endereço guarda qual é", async () => {
    render(tela());
    fireEvent.click(within(screen.getAllByTestId("campanha-linha")[0]).getByText("Black Friday"));
    const gaveta = await screen.findByTestId("gaveta");
    expect(within(gaveta).getByRole("heading", { name: "Black Friday" })).toBeInTheDocument();
    expect(within(gaveta).getByRole("button", { name: "Disparar a campanha Black Friday" })).toBeInTheDocument();
    expect(screen.getByTestId("endereco").textContent).toBe("?campanha=c1");
    fireEvent.click(within(gaveta).getByRole("button", { name: "Fechar a gaveta" }));
    await waitFor(() => expect(screen.queryByTestId("gaveta")).not.toBeInTheDocument());
    expect(screen.getByTestId("endereco").textContent).toBe("");
  });

  it("o aviso de campanha pausada abre direto nela; a que não existe mais não abre nada", () => {
    const { unmount } = render(tela("/settings/campaigns?campanha=c2"));
    expect(within(screen.getByTestId("gaveta")).getByRole("heading", { name: "Natal" })).toBeInTheDocument();
    unmount();
    render(tela("/settings/campaigns?campanha=apagada"));
    expect(screen.queryByTestId("gaveta")).not.toBeInTheDocument();
  });
});
