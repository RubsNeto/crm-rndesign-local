// SEG-9: a volta do Nylas com erro chega em Configurações > Agenda como
// calendar_error; a tela mostra a frase (nunca o código cru) e tira o parâmetro.
// E a tela em seções do kit: o calendário (com a confirmação de desconectar), as
// regras da IA e os textos de lembrete e de não comparecimento.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AgendaSettings from "./AgendaSettings";
import { classesCampo } from "@/components/via/Campo";
import type { CalendarStatus } from "@/hooks/useAgenda";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
/** A releitura do calendário e a ação em andamento. */
const calendario = vi.hoisted(() => ({ recarregar: vi.fn(), andamento: undefined as { action: string } | undefined }));
const estado = vi.hoisted(() => ({
  isAdmin: false,
  status: { credentials_ready: true, integration: null } as CalendarStatus,
  acao: vi.fn(),
  salvar: vi.fn(),
  setup: null as { contasAtivas: Record<string, unknown>[] } | null,
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isAdmin: estado.isAdmin }) }));
vi.mock("@/hooks/useOrgMembers", () => ({ useOrgMembers: () => ({ data: [] }) }));
vi.mock("@/hooks/useMessageTemplates", () => ({ useMessageTemplates: () => ({ data: null }) }));
vi.mock("@/hooks/useWhatsAppConfig", () => ({ useWhatsAppSetup: () => ({ data: estado.setup }) }));
vi.mock("@/hooks/useAgenda", () => ({
  WEEKDAY_LABEL: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"],
  useCalendarStatus: () => ({ data: estado.status, isLoading: false, isError: !estado.status, isFetching: false, refetch: calendario.recarregar }),
  useCalendarAction: () => ({ mutateAsync: estado.acao, isPending: !!calendario.andamento, variables: calendario.andamento }),
  useSchedulingPolicy: () => ({ data: null, isLoading: false }),
  useSaveSchedulingPolicy: () => ({ mutateAsync: estado.salvar, isPending: false }),
}));

const CONECTADO: CalendarStatus = {
  credentials_ready: true,
  integration: {
    id: "i1", provider: "nylas", grant_provider: "google", account_email: "ana@empresa.com", status: "active",
    sync_enabled: true, create_meet: true, last_synced_at: null, last_error: null,
  },
};

beforeEach(() => {
  calendario.andamento = undefined;
  calendario.recarregar.mockClear();
});

function Endereco() {
  const l = useLocation();
  return <p data-testid="endereco">{`${l.pathname}${l.search}`}</p>;
}

function montar(inicio = "/settings/agenda") {
  return render(
    <MemoryRouter initialEntries={[inicio]}>
      <AgendaSettings />
      <Endereco />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  toast.success.mockClear();
  toast.error.mockClear();
  estado.isAdmin = false;
  estado.setup = { contasAtivas: [] };
  estado.status = { credentials_ready: true, integration: null };
  estado.acao = vi.fn().mockResolvedValue({});
  estado.salvar = vi.fn().mockResolvedValue(undefined);
});

describe("AgendaSettings: erro da volta do calendário", () => {
  it("cancelado vira frase e o parâmetro sai", async () => {
    montar("/settings/agenda?calendar_error=cancelado&x=1");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("A conexão do calendário não terminou. Conecte de novo quando quiser."));
    expect(screen.getByTestId("endereco").textContent).toBe("/settings/agenda?x=1");
  });

  it("código desconhecido não aparece cru", async () => {
    montar("/settings/agenda?calendar_error=%3Cscript%3E");
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error.mock.calls[0][0]).not.toContain("<script>");
  });
});

describe("AgendaSettings: o calendário", () => {
  it("conectado: o estado e a conta à vista, e desconectar pede confirmação", async () => {
    estado.status = CONECTADO;
    montar();
    const cartao = screen.getByTestId("agenda-calendar");
    expect(within(cartao).getByText("Conectado")).toBeInTheDocument();
    expect(within(cartao).getByText("ana@empresa.com")).toBeInTheDocument();

    // Voltar fecha sem desconectar.
    fireEvent.click(screen.getByTestId("calendar-disconnect"));
    const pergunta = await screen.findByRole("alertdialog", { name: "Desconectar o calendário?" });
    fireEvent.click(within(pergunta).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(estado.acao).not.toHaveBeenCalled();

    // Confirmar desconecta, sem aviso de sucesso: o estado na tela já diz.
    fireEvent.click(screen.getByTestId("calendar-disconnect"));
    fireEvent.click(await screen.findByTestId("calendar-disconnect-confirmar"));
    await waitFor(() => expect(estado.acao).toHaveBeenCalledWith({ action: "disconnect" }));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("com erro na última reunião: \"Com problema\", e o motivo em português no lugar do texto do provedor (INT-9)", () => {
    estado.status = { ...CONECTADO, integration: { ...CONECTADO.integration!, last_error: "Unauthorized: grant expired" } };
    montar();
    const cartao = screen.getByTestId("agenda-calendar");
    expect(within(cartao).getByText("Com problema").closest("[data-tom]")).toHaveAttribute("data-tom", "atencao");
    expect(within(cartao).queryByText("Conectado")).toBeNull();
    expect(cartao).toHaveTextContent("A última reunião não entrou no calendário. Se acontecer de novo, desconecte e conecte outra vez.");
    expect(cartao).not.toHaveTextContent("Unauthorized");
  });

  it("enquanto desconecta, o botão espera; mudar a sala de vídeo não trava o Desconectar (TRV-10)", () => {
    estado.status = CONECTADO;
    calendario.andamento = { action: "disconnect" };
    const { unmount } = montar();
    expect(screen.getByTestId("calendar-disconnect")).toHaveAttribute("aria-busy", "true");
    unmount();
    calendario.andamento = { action: "update" };
    montar();
    expect(screen.getByTestId("calendar-disconnect")).not.toHaveAttribute("aria-busy", "true");
  });

  it("a leitura que falha diz isso, em vez de \"Não conectado\" e de pedir as credenciais (TRV-9)", () => {
    estado.status = undefined;
    montar();
    const cartao = screen.getByTestId("agenda-calendar");
    expect(cartao).toHaveTextContent("Não foi possível carregar o seu calendário");
    expect(cartao).not.toHaveTextContent(/Não conectado|credenciais/);
    expect(screen.queryByTestId("calendar-connect")).toBeNull();
    fireEvent.click(within(cartao).getByRole("button", { name: "Tentar de novo" }));
    expect(calendario.recarregar).toHaveBeenCalled();
  });

  it("sem conexão: o estado diz e o botão conecta", async () => {
    montar();
    expect(within(screen.getByTestId("agenda-calendar")).getByText("Não conectado")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("calendar-connect"));
    await waitFor(() => expect(estado.acao).toHaveBeenCalledWith({ action: "connect", app_origin: window.location.origin }));
  });

  it("a sala de vídeo é um interruptor com nome, que grava na hora", async () => {
    estado.status = CONECTADO;
    montar();
    fireEvent.click(screen.getByRole("switch", { name: "Criar sala de vídeo nas reuniões" }));
    await waitFor(() => expect(estado.acao).toHaveBeenCalledWith({ action: "update", create_meet: false }));
  });

  it("sem credenciais: o administrador vê o caminho para Integrações", () => {
    estado.isAdmin = true;
    estado.status = { credentials_ready: false, integration: null };
    montar();
    expect(screen.getByTestId("calendar-connect")).toBeDisabled();
    expect(screen.getByTestId("agenda-abrir-integracoes")).toHaveAttribute("href", "/settings/integrations?integration=nylas");
  });
});

describe("AgendaSettings: as regras da IA", () => {
  it("o membro vê só o calendário", () => {
    montar();
    expect(screen.queryByTestId("agenda-policy")).toBeNull();
  });

  it("as seções na ordem, com os textos de lembrete e de não comparecimento em caixa de texto", () => {
    estado.isAdmin = true;
    montar();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Seu calendário",
      "Reuniões marcadas pela IA",
      "Lembrete e não comparecimento",
    ]);
    expect(screen.getByLabelText("Texto do lembrete").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Texto quando o contato não comparece").tagName).toBe("TEXTAREA");
    expect(screen.getByTestId("policy-reminder-text")).toHaveAttribute("id", "pol-rem-text");
  });

  it("salvar grava a política inteira, com o dia marcado, e avisa", async () => {
    estado.isAdmin = true;
    montar();
    const sabado = screen.getByRole("button", { name: "Sáb" });
    expect(sabado).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(sabado);
    expect(sabado).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(screen.getByTestId("policy-notice"), { target: { value: "90" } });
    fireEvent.click(screen.getByTestId("policy-save"));
    await waitFor(() => expect(estado.salvar).toHaveBeenCalledTimes(1));
    expect(estado.salvar.mock.calls[0][0]).toMatchObject({ weekdays: [1, 2, 3, 4, 5, 6], min_notice_minutes: 90, ai_enabled: false });
    expect(toast.success).toHaveBeenCalledWith("Regras da agenda salvas.");
  });

  it("dá para apagar um número e escrever outro; vazio fica com o que valia, e fora do limite para nele", async () => {
    estado.isAdmin = true;
    montar();
    const antecedencia = screen.getByTestId("policy-notice");
    fireEvent.change(antecedencia, { target: { value: "" } });
    expect(antecedencia).toHaveValue(null);
    fireEvent.change(screen.getByTestId("policy-noshow"), { target: { value: "999" } });
    fireEvent.click(screen.getByTestId("policy-save"));
    await waitFor(() => expect(estado.salvar).toHaveBeenCalledWith(expect.objectContaining({ min_notice_minutes: 120, no_show_after_minutes: 240 })));
    // O campo mostra o que ficou valendo.
    await waitFor(() => expect(antecedencia).toHaveValue(120));
    expect(screen.getByTestId("policy-noshow")).toHaveValue(240);
  });

  it("sem travessão nem inglês na tela", () => {
    estado.isAdmin = true;
    estado.status = CONECTADO;
    const { container } = montar();
    expect(container.textContent).not.toMatch(/[—–]|no-show|template/i);
  });

  const META = { id: "m1", provider: "meta_official", channel: "whatsapp", role: "ambos", is_active: true, notifications_default: false };

  it("os Select têm a caixa do Campo (a mesma altura, letra e recuo dos campos ao lado)", () => {
    estado.isAdmin = true;
    estado.setup = { contasAtivas: [META] };
    montar();
    expect(document.getElementById("pol-dono")).toHaveClass(classesCampo.gatilho);
    expect(document.getElementById("pol-modelo")).toHaveClass(classesCampo.gatilho);
  });

  it("a dica do modelo do lembrete cita a Meta e o Zernio (o campo aparece para os dois)", () => {
    estado.isAdmin = true;
    estado.setup = { contasAtivas: [META] };
    montar();
    expect(screen.getByText("Pelo WhatsApp da Meta ou do Zernio, o lembrete só sai com um modelo aprovado. O texto abaixo entra na variável dele.")).toBeInTheDocument();
  });

  it("com os avisos saindo pelo Evolution, o lembrete não pede modelo", () => {
    estado.isAdmin = true;
    estado.setup = { contasAtivas: [META, { ...META, id: "e1", provider: "evolution", notifications_default: true }] };
    montar();
    expect(document.getElementById("pol-modelo")).toBeNull();
  });
});
