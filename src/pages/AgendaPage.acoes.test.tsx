import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { CLASSE_DE_DESTAQUE } from "@/components/via";
import AgendaPage from "./AgendaPage";

// Quinta, 19/11, 10h em Brasília: a semana na tela vai de 16 a 22 de novembro.
const AGORA = new Date("2026-11-19T13:00:00Z");

const banco = vi.hoisted(() => ({
  estado: { data: [] as unknown[], dataUpdatedAt: 0 },
  salvar: vi.fn(),
  mudar: vi.fn(),
  excluir: vi.fn(),
  janelas: [] as string[][],
  /** O que a janela pediu para achar o contato, e a falha da busca. */
  buscas: [] as string[],
  erroDaBusca: null as Error | null,
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, profile: { org_id: "org-1" } }) }));
vi.mock("@/hooks/useOrgMembers", () => ({
  useOrgMembers: () => ({ data: [] }),
  useOrgMemberNames: () => new Map([["eu", "Pedro"]]),
}));
vi.mock("@/hooks/useAgenda", async (original) => {
  const real = await original<typeof import("@/hooks/useAgenda")>();
  return {
    ...real,
    useAppointments: (inicio: string, fim: string) => {
      banco.janelas.push([inicio, fim]);
      return { ...banco.estado, isLoading: false, error: null };
    },
    useSaveAppointment: () => ({ mutateAsync: banco.salvar, isPending: false }),
    useSetAppointmentStatus: () => ({ mutateAsync: banco.mudar, isPending: false, variables: undefined }),
    useDeleteAppointment: () => ({ mutateAsync: banco.excluir, isPending: false }),
  };
});
vi.mock("@/hooks/useBuscaDeVinculos", async (original) => ({
  ...(await original<typeof import("@/hooks/useBuscaDeVinculos")>()),
  useBuscaDeContatos: (texto: string) => {
    banco.buscas.push(texto);
    return { data: [{ id: "c1", nome: "João Silva", detalhe: "joao@cliente.com" }], isLoading: false, error: banco.erroDaBusca };
  },
}));

function reuniao(id: string, titulo: string, inicio: string, status = "scheduled", mais: Record<string, unknown> = {}) {
  const fim = new Date(new Date(inicio).getTime() + 30 * 60_000).toISOString();
  return {
    id, title: titulo, starts_at: inicio, ends_at: fim, status, source: "manual",
    owner_id: "eu", contact_id: null, deal_id: null, description: null, location: null,
    reminder_sent_at: null, calendar_sync_status: null, calendar_sync_error: null, contacts: null, meeting_url: null,
    metadata: {}, ...mais,
  };
}

const BASE = [
  reuniao("marcada", "Apresentação", "2026-11-20T13:00:00Z"),
  reuniao("confirmada", "Demonstração", "2026-11-20T15:00:00Z", "confirmed"),
  reuniao("passou", "Diagnóstico", "2026-11-18T13:00:00Z"),
  reuniao("feita", "Fechamento", "2026-11-17T13:00:00Z", "completed"),
  // 23h de 19/11 em Brasília (já 20/11 em UTC): fica na quinta.
  reuniao("noite", "Conversa tarde", "2026-11-20T02:00:00Z"),
];

function Endereco() {
  const { pathname, search } = useLocation();
  return <p data-testid="endereco">{pathname + search}</p>;
}
const tela = (endereco = "/agenda") => (
  <MemoryRouter initialEntries={[endereco]}>
    <AgendaPage />
    <Endereco />
  </MemoryRouter>
);
const item = (id: string) => screen.getByTestId(`agenda-item-${id}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AGORA);
  banco.estado = { data: [...BASE], dataUpdatedAt: AGORA.getTime() - 60_000 };
  banco.janelas = [];
  banco.salvar.mockReset();
  banco.mudar.mockReset().mockResolvedValue(undefined);
  banco.excluir.mockReset().mockResolvedValue(undefined);
  banco.buscas = [];
  banco.erroDaBusca = null;
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});
afterEach(() => vi.useRealTimers());

describe("AgendaPage: cabeçalho e semana", () => {
  it("título, contagem da semana sem as canceladas, e a semana de Brasília", () => {
    banco.estado.data = [...BASE, reuniao("cancelada", "Sem efeito", "2026-11-21T13:00:00Z", "cancelled")];
    render(tela());
    expect(screen.getByRole("heading", { level: 1, name: "Agenda" })).toBeInTheDocument();
    expect(screen.getByText("5 reuniões nesta semana")).toBeInTheDocument();
    expect(screen.getByTestId("agenda-week")).toHaveTextContent("16 de nov. a 22 de nov.");
    expect(banco.janelas[0]).toEqual(["2026-11-16T03:00:00.000Z", "2026-11-23T03:00:00.000Z"]);
    expect(screen.getByRole("link", { name: /Configurar agenda/ })).toHaveAttribute("href", "/settings/agenda");
  });

  it("uma reunião no singular; nenhuma, com o vazio", () => {
    banco.estado.data = [BASE[0]];
    const { unmount } = render(tela());
    expect(screen.getByText("1 reunião nesta semana")).toBeInTheDocument();
    unmount();
    banco.estado.data = [];
    render(tela());
    expect(screen.getByText("Nenhuma reunião nesta semana")).toBeInTheDocument();
  });

  it("INT-9: a falha do calendário aparece na reunião, sem o texto técnico", () => {
    const comFalha = (id: string, motivo: string) =>
      reuniao(id, "Apresentação", "2026-11-20T13:00:00Z", "scheduled", { calendar_sync_status: "error", calendar_sync_error: motivo });
    banco.estado.data = [comFalha("crua", "Nylas 401: invalid grant"), comFalha("nossa", "A conta do calendário foi desligada.")];
    render(tela());
    expect(item("crua")).toHaveTextContent("· o calendário não foi atualizado");
    expect(item("crua")).not.toHaveTextContent("Nylas");
    expect(item("nossa")).toHaveTextContent("· calendário: A conta do calendário foi desligada.");
  });

  it("as setas andam uma semana", () => {
    render(tela());
    fireEvent.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByTestId("agenda-week")).toHaveTextContent("23 de nov. a 29 de nov.");
    fireEvent.click(screen.getByRole("button", { name: "Hoje" }));
    expect(screen.getByTestId("agenda-week")).toHaveTextContent("16 de nov. a 22 de nov.");
  });

  it("a semana fica no endereço: ir a um contato e voltar não leva à semana de hoje (VEN-22)", () => {
    render(tela());
    expect(screen.getByTestId("endereco")).toHaveTextContent(/^\/agenda$/);
    fireEvent.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByTestId("endereco")).toHaveTextContent(/^\/agenda\?semana=2026-11-23$/);
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByTestId("endereco")).toHaveTextContent(/^\/agenda$/);
  });

  it("o endereço com um dia abre a semana dele; o que não é um dia abre a de hoje", () => {
    for (const [semana, texto] of [["2026-12-10", "7 de dez. a 13 de dez."], ["2026-02-31", "16 de nov. a 22 de nov."], ["lixo", "16 de nov. a 22 de nov."]]) {
      const { unmount } = render(tela(`/agenda?semana=${semana}`));
      expect(screen.getByTestId("agenda-week")).toHaveTextContent(texto);
      unmount();
    }
  });

  it("a seta \"Semana anterior\" volta uma semana e pede a semana certa", () => {
    render(tela());
    fireEvent.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByTestId("agenda-week")).toHaveTextContent("9 de nov. a 15 de nov.");
    expect(banco.janelas.at(-1)).toEqual(["2026-11-09T03:00:00.000Z", "2026-11-16T03:00:00.000Z"]);
  });

  it("o \"Hoje\" tem a altura das setas (não é compacto)", () => {
    render(tela());
    expect(screen.getByRole("button", { name: "Hoje" })).not.toHaveAttribute("data-tamanho", "compacto");
  });

  it("o dia em caixa de frase, agrupado pelo dia de Brasília", () => {
    render(tela());
    expect(screen.getByRole("heading", { level: 2, name: "Sexta-feira, 20 de novembro" })).toBeInTheDocument();
    const quinta = screen.getByTestId("agenda-dia-2026-11-19");
    expect(within(quinta).getByRole("heading", { level: 2 })).toHaveTextContent(/^Quinta-feira, 19 de novembro$/);
    expect(within(quinta).getByText("Conversa tarde")).toBeInTheDocument();
    expect(item("noite")).toHaveTextContent("23:00 às 23:30");
  });
});

describe("AgendaPage: a próxima ação e o resto no menu", () => {
  const menu = (id: string) => {
    fireEvent.keyDown(within(item(id)).getByTestId("agenda-mais"), { key: "Enter" });
    return screen.getAllByRole("menuitem").map((m) => m.textContent);
  };

  it("marcada no futuro: Confirmar à vista; o resto no menu", () => {
    render(tela());
    expect(within(item("marcada")).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    expect(item("marcada")).toHaveTextContent("Marcada");
    expect(menu("marcada")).toEqual(["Remarcar", "Cancelar"]);
  });

  it("confirmada no futuro: nada à vista além do estado, porque ainda não aconteceu (AOV-6)", () => {
    render(tela());
    expect(item("confirmada")).toHaveTextContent("Confirmada");
    expect(within(item("confirmada")).getAllByRole("button")).toEqual([within(item("confirmada")).getByTestId("agenda-mais")]);
    expect(menu("confirmada")).toEqual(["Remarcar", "Cancelar"]);
  });

  it("confirmada que já começou: Realizada à vista, mesmo antes de terminar", () => {
    // Das 9h50 às 10h20 em Brasília, e agora são 10h.
    banco.estado.data = [reuniao("em-curso", "Em curso", "2026-11-19T12:50:00Z", "confirmed")];
    render(tela());
    expect(within(item("em-curso")).getByRole("button", { name: "Realizada" })).toBeInTheDocument();
    expect(menu("em-curso")).toEqual(["Não veio", "Remarcar", "Cancelar"]);
  });

  it("marcada que já passou: Realizada à vista e Não veio primeiro no menu", () => {
    render(tela());
    expect(within(item("passou")).getByRole("button", { name: "Realizada" })).toBeInTheDocument();
    expect(within(item("passou")).queryByRole("button", { name: "Confirmar" })).toBeNull();
    expect(menu("passou")).toEqual(["Não veio", "Remarcar", "Cancelar"]);
  });

  it("encerrada: só o estado, sem ação nem menu", () => {
    render(tela());
    expect(item("feita")).toHaveTextContent("Realizada");
    expect(within(item("feita")).queryByRole("button")).toBeNull();
  });

  it("não compareceu: Remarcar à vista abre a janela, e Realizada no menu corrige", async () => {
    banco.estado.data = [reuniao("faltou", "Proposta", "2026-11-18T13:00:00Z", "no_show")];
    render(tela());
    expect(item("faltou")).toHaveTextContent("Não compareceu");
    expect(menu("faltou")).toEqual(["Realizada"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Realizada" }));
    await waitFor(() => expect(banco.mudar).toHaveBeenCalledWith({ id: "faltou", status: "completed" }));
    fireEvent.click(within(item("faltou")).getByRole("button", { name: "Remarcar" }));
    expect(within(screen.getByTestId("agenda-dialog")).getByTestId("agenda-title")).toHaveValue("Proposta");
  });

  it("o lembrete que não saiu diz o motivo, e só enquanto a reunião está de pé", () => {
    const falhou = { reminder_sent_at: "2026-11-19T12:00:00Z", metadata: { reminder: { ok: false, motivo: "O contato está sem WhatsApp e sem e-mail." } } };
    banco.estado.data = [
      reuniao("sem-aviso", "Visita", "2026-11-20T13:00:00Z", "scheduled", falhou),
      reuniao("avisada", "Retorno", "2026-11-20T15:00:00Z", "confirmed", { reminder_sent_at: "2026-11-19T12:00:00Z" }),
      reuniao("acabou", "Primeira", "2026-11-17T15:00:00Z", "completed", falhou),
    ];
    render(tela());
    expect(within(item("sem-aviso")).getByTestId("agenda-lembrete-falhou"))
      .toHaveTextContent("O lembrete não saiu. O contato está sem WhatsApp e sem e-mail.");
    expect(item("sem-aviso")).not.toHaveTextContent("lembrete enviado");
    expect(item("avisada")).toHaveTextContent("lembrete enviado");
    expect(within(item("acabou")).queryByTestId("agenda-lembrete-falhou")).toBeNull();
  });

  it("a ação à vista grava o estado, sem aviso de sucesso", async () => {
    render(tela());
    fireEvent.click(within(item("marcada")).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(banco.mudar).toHaveBeenCalledWith({ id: "marcada", status: "confirmed" }));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("erro ao mudar o estado continua avisando", async () => {
    banco.mudar.mockRejectedValue(new Error("Sem conexão."));
    render(tela());
    fireEvent.click(within(item("marcada")).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Sem conexão."));
  });

  it("Cancelar pede confirmação antes de gravar", async () => {
    render(tela());
    menu("marcada");
    fireEvent.click(screen.getByTestId("agenda-cancel"));
    const confirmacao = screen.getByRole("alertdialog", { name: "Cancelar esta reunião?" });
    expect(banco.mudar).not.toHaveBeenCalled();
    expect(within(confirmacao).getByRole("button", { name: "Voltar" })).toBeInTheDocument();
    fireEvent.click(within(confirmacao).getByTestId("agenda-cancel-confirmar"));
    await waitFor(() => expect(banco.mudar).toHaveBeenCalledWith({ id: "marcada", status: "cancelled" }));
  });

  describe("excluir a que foi criada por engano (AOV-6)", () => {
    const abrirExclusao = () => {
      banco.estado.data = [reuniao("engano", "Reunião errada", "2026-11-20T13:00:00Z", "cancelled")];
      render(tela());
      expect(menu("engano")).toEqual(["Excluir"]);
      fireEvent.click(screen.getByTestId("agenda-excluir"));
      return screen.getByRole("alertdialog", { name: "Excluir esta reunião?" });
    };

    it("só depois de cancelada, e pede confirmação", async () => {
      const janela = abrirExclusao();
      expect(janela).toHaveTextContent('"Reunião errada" sai da agenda e do histórico. Não dá para desfazer.');
      expect(banco.excluir).not.toHaveBeenCalled();
      fireEvent.click(within(janela).getByRole("button", { name: "Excluir reunião" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(banco.excluir).toHaveBeenCalledWith("engano");
      expect(toast.success).not.toHaveBeenCalled();
    });

    it("se o banco recusa, avisa e a pergunta continua aberta", async () => {
      banco.excluir.mockRejectedValue(new Error("permission denied for table appointments"));
      const janela = abrirExclusao();
      fireEvent.click(within(janela).getByRole("button", { name: "Excluir reunião" }));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível excluir. Tente de novo."));
      expect(screen.getByRole("alertdialog", { name: "Excluir esta reunião?" })).toBeInTheDocument();
    });
  });

  it("ao cancelar, diz que depois dá para excluir", () => {
    render(tela());
    menu("marcada");
    fireEvent.click(screen.getByTestId("agenda-cancel"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent('"Apresentação" fica na agenda como cancelada. Depois disso, dá para excluir.');
  });

  it("Voltar não cancela", () => {
    render(tela());
    menu("marcada");
    fireEvent.click(screen.getByTestId("agenda-cancel"));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(banco.mudar).not.toHaveBeenCalled();
  });

  it("Remarcar abre a janela com os dados da reunião, o início no horário de Brasília e a duração", () => {
    render(tela());
    menu("confirmada");
    fireEvent.click(screen.getByRole("menuitem", { name: "Remarcar" }));
    const janela = screen.getByTestId("agenda-dialog");
    expect(within(janela).getByRole("heading", { name: "Remarcar reunião" })).toBeInTheDocument();
    expect(within(janela).getByTestId("agenda-title")).toHaveValue("Demonstração");
    // 15:00 UTC é meio-dia em Brasília, seja qual for o fuso do navegador.
    expect(within(janela).getByTestId("agenda-start")).toHaveValue("2026-11-20T12:00");
    expect(within(janela).getByLabelText("Duração (min)")).toHaveValue(30);
  });

  it("remarcar grava o início lido como hora de Brasília", async () => {
    banco.salvar.mockResolvedValue(BASE[1]);
    render(tela());
    menu("confirmada");
    fireEvent.click(screen.getByRole("menuitem", { name: "Remarcar" }));
    fireEvent.change(screen.getByTestId("agenda-start"), { target: { value: "2026-11-25T14:30" } });
    fireEvent.click(screen.getByTestId("agenda-save"));
    await waitFor(() =>
      expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({ starts_at: "2026-11-25T17:30:00.000Z", duration_minutes: 30 })),
    );
  });
});

describe("AgendaPage: o que a janela confere antes de gravar", () => {
  const abrir = () => {
    render(tela());
    fireEvent.click(screen.getByTestId("agenda-new"));
    fireEvent.change(screen.getByTestId("agenda-title"), { target: { value: "Visita" } });
  };
  const gravar = () => fireEvent.click(screen.getByTestId("agenda-save"));
  const duracao = () => screen.getByLabelText("Duração (min)");

  it("data que não existe ou fora do limite pede para conferir, e não grava (AOV-2)", () => {
    abrir();
    const inicio = screen.getByTestId("agenda-start");
    // Com o `max`, o navegador não deixa digitar ano com cinco números.
    expect(inicio).toHaveAttribute("max", "2031-12-31T23:59");
    for (const valor of ["", "0026-11-25T14:30"]) {
      fireEvent.change(inicio, { target: { value: valor } });
      gravar();
      expect(toast.error).toHaveBeenLastCalledWith("Confira a data e a hora da reunião.");
    }
    expect(toast.error).toHaveBeenCalledTimes(2);
    expect(banco.salvar).not.toHaveBeenCalled();
  });

  it("a duração pode ser apagada para escrever outra, e vai de 15 a 240 (VEN-27)", async () => {
    banco.salvar.mockResolvedValue(BASE[0]);
    abrir();
    for (const valor of ["", "1", "999"]) {
      fireEvent.change(duracao(), { target: { value: valor } });
      expect(duracao()).toHaveDisplayValue(valor);
      gravar();
      expect(toast.error).toHaveBeenLastCalledWith("A duração vai de 15 a 240 minutos.");
    }
    expect(toast.error).toHaveBeenCalledTimes(3);
    expect(banco.salvar).not.toHaveBeenCalled();
    fireEvent.change(duracao(), { target: { value: "45" } });
    gravar();
    await waitFor(() => expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({ duration_minutes: 45 })));
  });

  it("remarcar a reunião comprida que veio do Cal.com mantém a duração dela", async () => {
    const comprida = { ...reuniao("oficina", "Oficina", "2026-11-20T13:00:00Z"), ends_at: "2026-11-20T21:00:00Z" };
    banco.estado.data = [comprida];
    banco.salvar.mockResolvedValue(comprida);
    render(tela());
    fireEvent.keyDown(screen.getByTestId("agenda-mais"), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Remarcar" }));
    expect(duracao()).toHaveValue(480);
    gravar();
    await waitFor(() => expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({ duration_minutes: 480 })));
  });

  it("o contato se acha por qualquer parte do nome, e-mail ou telefone, e vai com a reunião (VEN-27)", async () => {
    banco.salvar.mockResolvedValue(BASE[0]);
    render(tela());
    // Fechada, a janela não lê contatos.
    expect(banco.buscas).toEqual([]);
    fireEvent.click(screen.getByTestId("agenda-new"));
    fireEvent.change(screen.getByTestId("agenda-title"), { target: { value: "Visita" } });
    const busca = screen.getByLabelText("Buscar contato");
    expect(busca).toHaveAttribute("placeholder", "Nome, e-mail ou telefone");
    fireEvent.change(busca, { target: { value: "silva" } });
    await waitFor(() => expect(banco.buscas[banco.buscas.length - 1]).toBe("silva"));
    const escolha = screen.getByRole("combobox", { name: "Contato" });
    expect(within(escolha).getAllByRole("option").map((o) => o.textContent)).toEqual(["Sem contato", "João Silva · joao@cliente.com"]);
    fireEvent.change(escolha, { target: { value: "c1" } });
    gravar();
    await waitFor(() => expect(banco.salvar).toHaveBeenCalledWith(expect.objectContaining({ contact_id: "c1" })));
  });

  it("se a busca de contato falha, a janela diz", () => {
    banco.erroDaBusca = new Error("permission denied for function buscar_contatos");
    abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível buscar os contatos. Tente de novo.");
  });
});

describe("AgendaPage: o fuso do navegador", () => {
  it("noutro fuso, o início diz que é a hora de Brasília", () => {
    const fuso = vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(0);
    try {
      render(tela());
      fireEvent.click(screen.getByTestId("agenda-new"));
      expect(screen.getByTestId("agenda-start-fuso")).toHaveTextContent("No horário de Brasília.");
      expect(screen.getByTestId("agenda-start")).toHaveAccessibleDescription("No horário de Brasília.");
    } finally {
      fuso.mockRestore();
    }
  });

  it("em Brasília, sem a dica", () => {
    const fuso = vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(180);
    try {
      render(tela());
      fireEvent.click(screen.getByTestId("agenda-new"));
      expect(screen.queryByTestId("agenda-start-fuso")).toBeNull();
    } finally {
      fuso.mockRestore();
    }
  });
});

describe("AgendaPage: a linha", () => {
  it("o canto arredondado só vem com o destaque", () => {
    render(tela());
    expect(item("marcada").className).not.toMatch(/rounded/);
  });

  it("no celular, o \"...\" fica no canto de cima da reunião, e a hora deixa espaço para ele", () => {
    render(tela());
    expect(item("marcada")).toHaveClass("relative");
    const lugar = within(item("marcada")).getByTestId("agenda-mais-lugar");
    expect(lugar).toHaveClass("absolute", "right-2", "top-2", "sm:static");
    expect(within(item("marcada")).getByText(/às/)).toHaveClass("pr-10", "sm:pr-0");
  });

  it("o Estado vem primeiro no lado, com largura mínima, para ficar numa coluna só", () => {
    render(tela());
    for (const id of ["marcada", "feita"]) {
      const lado = within(item(id)).getByTestId("agenda-item-lado");
      expect(lado).toHaveClass("sm:min-w-[24rem]");
      expect(lado.firstElementChild).toHaveClass("min-w-[8.5rem]");
    }
  });

  it("com a tela aberta, a reunião que começa troca a ação à vista no minuto seguinte", () => {
    // Este teste também precisa do relógio de 1 minuto: troca o relógio falso só de data.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(AGORA);
    // Começa às 10h20 em Brasília, e agora são 10h.
    banco.estado.data = [reuniao("agora", "Daqui a pouco", "2026-11-19T13:20:00Z")];
    render(tela());
    expect(within(item("agora")).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(21 * 60_000));
    expect(within(item("agora")).getByRole("button", { name: "Realizada" })).toBeInTheDocument();
    expect(within(item("agora")).queryByRole("button", { name: "Confirmar" })).toBeNull();
  });
});

describe("AgendaPage: ao salvar na janela", () => {
  async function marcar(inicio: string) {
    const r = render(tela());
    const salva = reuniao("nova", "Reunião nova", inicio);
    banco.salvar.mockResolvedValue(salva);
    fireEvent.click(screen.getByTestId("agenda-new"));
    fireEvent.change(screen.getByTestId("agenda-title"), { target: { value: "Reunião nova" } });
    fireEvent.click(screen.getByTestId("agenda-save"));
    await waitFor(() => expect(banco.salvar).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId("agenda-dialog")).toBeNull());
    return { r, salva };
  }

  it("na semana da tela: a reunião acende na lista, sem aviso", async () => {
    const { r, salva } = await marcar("2026-11-21T13:00:00Z");
    banco.estado = { data: [...BASE, salva], dataUpdatedAt: AGORA.getTime() + 1000 };
    act(() => r.rerender(tela()));
    expect(item("nova").className).toContain(CLASSE_DE_DESTAQUE);
    expect(item("marcada").className).not.toContain(CLASSE_DE_DESTAQUE);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("fora da semana: avisa o dia", async () => {
    const { r } = await marcar("2026-11-26T13:00:00Z");
    banco.estado = { data: [...BASE], dataUpdatedAt: AGORA.getTime() + 1000 };
    act(() => r.rerender(tela()));
    expect(toast.success).toHaveBeenCalledWith("Reunião marcada para quinta-feira, 26 de novembro.");
  });

  it("o botão de salvar segue com a marca da telemetria", () => {
    render(tela());
    fireEvent.click(screen.getByTestId("agenda-new"));
    expect(screen.getByTestId("agenda-save")).toHaveAttribute("data-via-event", "salvar_compromisso");
  });
});
