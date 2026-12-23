import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { Convite, TeamMember } from "@/hooks/useTeamManagement";
import TeamSettings from "./TeamSettings";

/**
 * Usuários › Equipe: a lista na Tabela do kit, um papel por pessoa, o gerente de cada
 * vendedor, a confirmação antes de rejeitar (CFG-6), a escolha de quem fica com os
 * clientes antes de alguém sair e o convite por link (CFG-27: copiar com nome e aviso
 * de falha).
 */

const { equipe, leitura, regras, carteira, convites, criarDireto } = vi.hoisted(() => {
  const acao = () => ({ mutate: vi.fn(), mutateAsync: vi.fn().mockResolvedValue({}), isPending: false });
  return {
    equipe: {
      members: [] as TeamMember[],
      approveMember: acao(),
      rejectMember: acao(),
      changeRole: acao(),
      setManager: acao(),
      setRodizio: acao(),
      deactivateMember: acao(),
      reactivateMember: acao(),
      passarClientes: acao(),
      setAssignedChannels: acao(),
      convidar: acao(),
      cancelarConvite: acao(),
    },
    leitura: { isError: false, isFetching: false, refetch: vi.fn() },
    regras: { carteira: "propria", distribuicao: "fila" as string, carregando: false },
    carteira: { data: { contatos: 0, negocios: 0, conversas: 0, tarefas: 0 }, isLoading: false, isError: false },
    convites: { data: [] as Convite[] },
    criarDireto: vi.fn(),
  };
});

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useActiveChannels", () => ({ useActiveChannels: () => ({ channels: ["whatsapp"], isLoading: false }) }));
vi.mock("@/hooks/useTeamManagement", () => ({
  useTeamManagement: () => ({ ...equipe, ...leitura, isLoading: false }),
  useConvites: () => convites,
  useCarteiraDe: () => carteira,
  chamarEquipe: criarDireto,
}));
vi.mock("@/hooks/useRegrasDaEquipe", () => ({ useRegrasDaEquipe: () => regras }));
vi.mock("@/hooks/useSetup", () => ({ useOrganization: () => ({ data: { name: "Padaria Sol" } }) }));

function pessoa(id: string, full_name: string, extra: Partial<TeamMember> = {}): TeamMember {
  return {
    id, full_name, email: `${id}@empresa.com.br`, phone: null, company: null, avatar_url: null, status: null,
    is_active: true, is_approved: true, org_id: "o1", crm_role: null, manager_id: null, assigned_channels: [],
    created_at: null, updated_at: null, role: "member", ...extra,
  };
}

const ANA = pessoa("ana", "Ana Souza", { role: "admin" });
const BETO = pessoa("beto", "Beto Lima");
const CAIO = pessoa("caio", "Caio Nunes", { is_approved: false, is_active: true });
const DORA = pessoa("dora", "Dora Reis", { is_active: false });
const GIL = pessoa("gil", "Gil Prado", { crm_role: "gerente" });

beforeEach(() => {
  equipe.members = [ANA, BETO, CAIO, DORA];
  for (const m of Object.values(equipe)) {
    if (Array.isArray(m)) continue;
    m.mutate.mockReset();
    m.mutateAsync.mockReset().mockResolvedValue({});
  }
  leitura.isError = false;
  regras.distribuicao = "fila";
  carteira.data = { contatos: 0, negocios: 0, conversas: 0, tarefas: 0 };
  convites.data = [];
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

const convite = (id: string, email: string, dias: number, extra: Partial<Convite> = {}): Convite => ({
  id, email, papel: "member", crm_role: "gerente", manager_id: null, convidado_por: "ana",
  expira_em: new Date(Date.now() + dias * 86_400_000).toISOString(), ...extra,
});
const montar = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><TeamSettings /></MemoryRouter></QueryClientProvider>);
const linha = (nome: string) =>
  screen.getAllByTestId("usuario-linha").find((l) => l.textContent?.includes(nome)) as HTMLElement;

async function escolherNoMenu(nome: string, item: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Ações para ${nome}` }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

describe("TeamSettings: enquanto grava", () => {
  it.each([
    ["Aprovar", "Caio Nunes", "approveMember"],
    ["Reativar", "Dora Reis", "reactivateMember"],
  ] as const)("%s não pode ser pedido de novo (TRV-10)", async (item, nome, acao) => {
    equipe[acao].isPending = true;
    montar();
    fireEvent.keyDown(screen.getByRole("button", { name: `Ações para ${nome}` }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: item })).toHaveAttribute("aria-disabled", "true");
    equipe[acao].isPending = false;
  });
});

describe("TeamSettings: a lista", () => {
  it("mostra as pessoas na Tabela, com a situação de cada uma, e a lista é mascarada para a telemetria", () => {
    montar();
    const tabela = screen.getByRole("table", { name: "Equipe" });
    expect(within(tabela).getAllByTestId("usuario-linha")).toHaveLength(4);
    expect(linha("Caio Nunes")).toHaveTextContent("Pendente");
    expect(linha("Beto Lima")).toHaveTextContent("Ativo");
    expect(linha("Dora Reis")).toHaveTextContent("Inativo");
    expect(tabela.querySelector("tbody")).toHaveAttribute("data-via-mask");
  });

  it("a leitura que falha mostra o erro com \"Tentar de novo\", e não \"Ninguém na equipe ainda\"", () => {
    equipe.members = [];
    leitura.isError = true;
    montar();
    expect(screen.queryByText("Ninguém na equipe ainda")).toBeNull();
    const erro = screen.getByTestId("error-state");
    expect(erro).toHaveTextContent("Não foi possível carregar a equipe");
    fireEvent.click(within(erro).getByRole("button", { name: "Tentar de novo" }));
    expect(leitura.refetch).toHaveBeenCalled();
  });

  it("um papel por pessoa, em português; trocar manda o papel escolhido", () => {
    montar();
    const papel = screen.getByRole("combobox", { name: "Papel de Beto Lima" });
    expect(within(papel).getAllByRole("option").map((o) => o.textContent)).toEqual(["Diretor", "Gerente", "Vendedor"]);
    // Membro sem função é vendedor.
    expect(papel).toHaveValue("vendedor");
    expect(screen.getByRole("combobox", { name: "Papel de Ana Souza" })).toHaveValue("admin");
    expect(screen.queryByText(/^(admin|member)$/)).toBeNull();
    fireEvent.change(papel, { target: { value: "gerente" } });
    expect(equipe.changeRole.mutate).toHaveBeenCalledWith({ userId: "beto", papel: "gerente" });
  });

  it("a coluna Gerente só existe com algum gerente, e só para vendedor", () => {
    const { unmount } = montar();
    expect(screen.queryByRole("columnheader", { name: "Gerente" })).toBeNull();
    unmount();
    equipe.members = [ANA, { ...BETO, manager_id: "gil" }, GIL];
    montar();
    expect(screen.getByRole("columnheader", { name: "Gerente" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Gerente de Ana Souza" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Gerente de Gil Prado" })).toBeNull();
    const seletor = screen.getByRole("combobox", { name: "Gerente de Beto Lima" });
    expect(seletor).toHaveValue("gil");
    fireEvent.change(seletor, { target: { value: "nenhum" } });
    expect(equipe.setManager.mutate).toHaveBeenCalledWith({ userId: "beto", gerenteId: null });
  });

  it("quem foi recusado aparece como Recusado, não como Pendente, e pode ser aprovado", async () => {
    equipe.members = [ANA, pessoa("eva", "Eva Melo", { is_approved: false, is_active: false })];
    montar();
    expect(linha("Eva Melo")).toHaveTextContent("Recusado");
    expect(screen.getByRole("radio", { name: "Pendentes, 0" })).toBeInTheDocument();
    await escolherNoMenu("Eva Melo", "Aprovar");
    expect(equipe.approveMember.mutate).toHaveBeenCalledWith("eva");
  });

  it("o administrador escolhe se entra no rodízio; sem rodízio, a opção não existe", async () => {
    const { unmount } = montar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Ações para Ana Souza" }), { key: "Enter" });
    await screen.findByRole("menuitem", { name: "Desativar" });
    expect(screen.queryByRole("menuitem", { name: "Pôr no rodízio" })).toBeNull();
    unmount();
    regras.distribuicao = "rodizio";
    montar();
    await escolherNoMenu("Ana Souza", "Pôr no rodízio");
    expect(equipe.setRodizio.mutate).toHaveBeenCalledWith({ userId: "ana", participa: true });
  });

  it("o filtro de situação mostra só os pendentes", () => {
    montar();
    fireEvent.click(screen.getByRole("radio", { name: "Pendentes, 1" }));
    return waitFor(() => {
      expect(screen.getAllByTestId("usuario-linha")).toHaveLength(1);
      expect(screen.getByTestId("usuario-linha")).toHaveTextContent("Caio Nunes");
    });
  });

  it("aprovar não pede confirmação", async () => {
    montar();
    await escolherNoMenu("Caio Nunes", "Aprovar");
    expect(equipe.approveMember.mutate).toHaveBeenCalledWith("caio");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("quem espera aprovação tem o botão à vista, sem abrir o menu da linha; os outros não", () => {
    montar();
    expect(screen.getAllByRole("button", { name: /^Aprovar / }).map((b) => b.getAttribute("aria-label"))).toEqual(["Aprovar Caio Nunes"]);
    fireEvent.click(screen.getByRole("button", { name: "Aprovar Caio Nunes" }));
    expect(equipe.approveMember.mutate).toHaveBeenCalledWith("caio");
  });

  it("quem foi convidado e criou a conta sem o link só entra depois da pergunta, que diz o papel do convite", async () => {
    convites.data = [convite("c-1", "caio@empresa.com.br", 3, { papel: "admin", crm_role: null })];
    montar();
    await escolherNoMenu("Caio Nunes", "Aprovar");
    const pergunta = await screen.findByTestId("usuario-aprovar");
    expect(pergunta).toHaveTextContent("caio@empresa.com.br, mas esta conta foi criada sem o link do convite");
    expect(pergunta).toHaveTextContent("entra como Administrador");
    expect(equipe.approveMember.mutate).not.toHaveBeenCalled();
    fireEvent.click(within(pergunta).getByRole("button", { name: "Aprovar" }));
    expect(equipe.approveMember.mutateAsync).toHaveBeenCalledWith("caio");
    await waitFor(() => expect(screen.queryByTestId("usuario-aprovar")).toBeNull());
  });

  it("com o convite vencido, aprova direto: o papel dele não vale mais", async () => {
    convites.data = [convite("c-1", "caio@empresa.com.br", -1)];
    montar();
    await escolherNoMenu("Caio Nunes", "Aprovar");
    expect(equipe.approveMember.mutate).toHaveBeenCalledWith("caio");
  });
});

describe("TeamSettings: rejeitar pede confirmação (CFG-6)", () => {
  it("pergunta antes e só rejeita no confirmar", async () => {
    montar();
    await escolherNoMenu("Caio Nunes", "Rejeitar");
    const confirmacao = await screen.findByRole("alertdialog");
    expect(within(confirmacao).getByRole("heading", { name: "Rejeitar este cadastro?" })).toBeInTheDocument();
    expect(confirmacao).toHaveTextContent("Caio Nunes não entra na plataforma");
    expect(equipe.rejectMember.mutateAsync).not.toHaveBeenCalled();
    fireEvent.click(within(confirmacao).getByRole("button", { name: "Rejeitar" }));
    expect(equipe.rejectMember.mutateAsync).toHaveBeenCalledWith("caio");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("TeamSettings: quem sai deixa os clientes com alguém", () => {
  it("sem nada no nome: diz o efeito e desativa; Voltar não desativa", async () => {
    montar();
    await escolherNoMenu("Beto Lima", "Desativar");
    const janela = await screen.findByRole("alertdialog");
    expect(within(janela).getByRole("heading", { name: "Desativar esta pessoa?" })).toBeInTheDocument();
    expect(janela).toHaveTextContent("Beto Lima perde o acesso na hora");
    expect(within(janela).queryByLabelText("Quem fica com os clientes?")).toBeNull();
    fireEvent.click(within(janela).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(equipe.deactivateMember.mutate).not.toHaveBeenCalled();
    await escolherNoMenu("Beto Lima", "Desativar");
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Desativar" }));
    expect(equipe.deactivateMember.mutate).toHaveBeenCalledWith({ userId: "beto" }, expect.anything());
  });

  it("avisa que os convites que a pessoa mandou são cancelados, e só os dela", async () => {
    convites.data = [convite("c-1", "eva@empresa.com.br", 3), convite("c-2", "ivo@empresa.com.br", 3, { convidado_por: "beto" })];
    montar();
    await escolherNoMenu("Beto Lima", "Desativar");
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("O convite que mandou e ainda não foi usado é cancelado.");
  });

  it("com clientes: mostra quantos, não deixa sair sem escolher e não oferece a própria pessoa nem quem está fora", async () => {
    carteira.data = { contatos: 12, negocios: 3, conversas: 1, tarefas: 0 };
    montar();
    await escolherNoMenu("Beto Lima", "Desativar");
    const janela = await screen.findByRole("alertdialog");
    expect(janela).toHaveTextContent("No nome de Beto Lima: 12 clientes, 3 negócios abertos e 1 conversa.");
    const botao = within(janela).getByRole("button", { name: "Desativar" });
    expect(botao).toBeDisabled();
    const destino = within(janela).getByRole("combobox");
    expect(within(destino).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Ana Souza", "Ninguém, ficam sem responsável", "Manter no nome de Beto Lima",
    ]);
    fireEvent.change(destino, { target: { value: "ana" } });
    expect(botao).toBeEnabled();
    fireEvent.click(botao);
    expect(equipe.deactivateMember.mutate).toHaveBeenCalledWith({ userId: "beto", herdeiro: "ana" }, expect.anything());
  });

  it.each([
    ["ninguem", { userId: "beto", herdeiro: null }],
    ["manter", { userId: "beto" }],
  ])("a escolha '%s' vai certa para o servidor", async (valor, pedido) => {
    carteira.data = { contatos: 1, negocios: 0, conversas: 0, tarefas: 0 };
    montar();
    await escolherNoMenu("Beto Lima", "Desativar");
    const janela = await screen.findByRole("alertdialog");
    fireEvent.change(within(janela).getByRole("combobox"), { target: { value: valor } });
    fireEvent.click(within(janela).getByRole("button", { name: "Desativar" }));
    expect(equipe.deactivateMember.mutate).toHaveBeenCalledWith(pedido, expect.anything());
  });

  it("dá para passar os clientes de quem já saiu, sem desativar ninguém", async () => {
    carteira.data = { contatos: 4, negocios: 0, conversas: 0, tarefas: 0 };
    montar();
    await escolherNoMenu("Dora Reis", "Passar os clientes");
    const janela = await screen.findByRole("alertdialog");
    fireEvent.change(within(janela).getByRole("combobox"), { target: { value: "beto" } });
    fireEvent.click(within(janela).getByRole("button", { name: "Passar os clientes" }));
    expect(equipe.passarClientes.mutate).toHaveBeenCalledWith({ userId: "dora", herdeiro: "beto" }, expect.anything());
    expect(equipe.deactivateMember.mutate).not.toHaveBeenCalled();
  });
});

describe("TeamSettings: o convite (CFG-27)", () => {
  it("na instalação própria o master cria o usuário com senha inicial", async () => {
    vi.stubEnv("VITE_FLOWCRM_SELF_HOSTED", "true");
    criarDireto.mockResolvedValue({});
    try {
      montar();
      fireEvent.click(screen.getByRole("button", { name: "Criar usuário" }));
      fireEvent.change(await screen.findByLabelText("E-mail da pessoa"), { target: { value: "nova@empresa.com.br" } });
      fireEvent.change(screen.getByLabelText("Nome da pessoa"), { target: { value: "Nova Pessoa" } });
      fireEvent.change(screen.getByLabelText("Senha inicial"), { target: { value: "Teste123!" } });
      fireEvent.click(screen.getByTestId("convite-criar"));
      await waitFor(() => expect(criarDireto).toHaveBeenCalledWith({ acao: "convidar", email: "nova@empresa.com.br", papel: "vendedor", gerente_id: null, nome: "Nova Pessoa", senha_inicial: "Teste123!" }, expect.any(String)));
    } finally {
      vi.unstubAllEnvs();
    }
  });
  const escreverNaAreaDeTransferencia = vi.fn();
  const LINK = `${window.location.origin}/auth?convite=c-1`;
  beforeEach(() => {
    escreverNaAreaDeTransferencia.mockReset();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escreverNaAreaDeTransferencia }, configurable: true });
    // O servidor aceita e devolve o id do convite.
    equipe.convidar.mutate.mockImplementation((_pedido, opcoes) => opcoes.onSuccess({ convite: "c-1" }));
  });

  const criar = async (email = "Eva@Empresa.com.br ") => {
    fireEvent.click(screen.getByRole("button", { name: "Convidar pessoa" }));
    fireEvent.change(await screen.findByLabelText("E-mail da pessoa"), { target: { value: email } });
    fireEvent.click(screen.getByTestId("convite-criar"));
  };

  it("e-mail errado não vira convite", async () => {
    montar();
    await criar("eva");
    expect(await screen.findByText("Escreva o e-mail da pessoa, como nome@empresa.com.br.")).toBeInTheDocument();
    expect(equipe.convidar.mutate).not.toHaveBeenCalled();
  });

  it("cria com o papel e o gerente escolhidos e mostra o link, que o botão copia", async () => {
    escreverNaAreaDeTransferencia.mockResolvedValue(undefined);
    equipe.members = [ANA, BETO, GIL];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Convidar pessoa" }));
    fireEvent.change(await screen.findByLabelText("E-mail da pessoa"), { target: { value: "Eva@Empresa.com.br " } });
    expect(screen.getByTestId("convite")).toHaveTextContent("Vê os clientes dele e os que estão sem responsável.");
    fireEvent.change(screen.getByLabelText("Gerente"), { target: { value: "gil" } });
    fireEvent.click(screen.getByTestId("convite-criar"));
    expect(equipe.convidar.mutate).toHaveBeenCalledWith(
      { email: "eva@empresa.com.br", papel: "vendedor", gerenteId: "gil" }, expect.anything(),
    );
    expect(await screen.findByLabelText("Link do convite")).toHaveValue(LINK);
    fireEvent.click(screen.getByRole("button", { name: "Copiar o link" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Link copiado"));
    expect(escreverNaAreaDeTransferencia).toHaveBeenCalledWith(LINK);
  });

  it("só vendedor tem gerente: trocando o papel, a escolha não vai junto", async () => {
    equipe.members = [ANA, GIL];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Convidar pessoa" }));
    fireEvent.change(await screen.findByLabelText("E-mail da pessoa"), { target: { value: "eva@empresa.com.br" } });
    fireEvent.change(screen.getByLabelText("Gerente"), { target: { value: "gil" } });
    fireEvent.change(screen.getByLabelText("Papel"), { target: { value: "diretor" } });
    expect(screen.queryByLabelText("Gerente")).toBeNull();
    fireEvent.click(screen.getByTestId("convite-criar"));
    expect(equipe.convidar.mutate).toHaveBeenCalledWith(
      { email: "eva@empresa.com.br", papel: "diretor", gerenteId: null }, expect.anything(),
    );
  });

  it("WhatsApp e e-mail abrem com o texto pronto, com a empresa e o e-mail que vale", async () => {
    montar();
    await criar();
    const zap = await screen.findByRole("link", { name: "Mandar pelo WhatsApp" });
    const texto = new URL(zap.getAttribute("href")!).searchParams.get("text")!;
    expect(texto).toContain("Padaria Sol");
    expect(texto).toContain("eva@empresa.com.br");
    expect(texto).toContain(LINK);
    expect(screen.getByRole("link", { name: "Mandar por e-mail" }).getAttribute("href")).toMatch(/^mailto:eva@empresa\.com\.br\?/);
  });

  it("avisa quando o navegador recusa a cópia", async () => {
    escreverNaAreaDeTransferencia.mockRejectedValue(new Error("NotAllowedError"));
    montar();
    await criar();
    fireEvent.click(await screen.findByRole("button", { name: "Copiar o link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("O navegador não deixou copiar. Selecione o texto e copie à mão."));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("os convites enviados aparecem com o prazo; o vencido não dá link; cancelar pergunta antes", async () => {
    convites.data = [convite("c-1", "eva@empresa.com.br", 3), convite("c-2", "ivo@empresa.com.br", -1)];
    montar();
    const [eva, ivo] = screen.getAllByTestId("convite-aberto");
    expect(eva).toHaveTextContent("Gerente");
    expect(eva).toHaveTextContent("Vence em 3 dias");
    expect(ivo).toHaveTextContent("Vencido");
    expect(within(ivo).queryByRole("button", { name: /Copiar/ })).toBeNull();
    fireEvent.click(within(eva).getByRole("button", { name: "Cancelar o convite de eva@empresa.com.br" }));
    const pergunta = await screen.findByRole("alertdialog");
    expect(pergunta).toHaveTextContent("para de funcionar");
    expect(equipe.cancelarConvite.mutateAsync).not.toHaveBeenCalled();
    fireEvent.click(within(pergunta).getByRole("button", { name: "Cancelar convite" }));
    expect(equipe.cancelarConvite.mutateAsync).toHaveBeenCalledWith("c-1");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("TeamSettings: o e-mail e o convite", () => {
  it("o e-mail fica sob o nome, na coluna principal, sem coluna própria (que sumia abaixo de 1280)", () => {
    montar();
    const tabela = screen.getByRole("table", { name: "Equipe" });
    expect(within(tabela).queryByRole("columnheader", { name: "E-mail" })).toBeNull();
    const email = within(linha("Beto Lima")).getByTestId("usuario-email");
    expect(email).toHaveTextContent("beto@empresa.com.br");
    // Na mesma célula do nome.
    expect(email.closest("td")).toHaveTextContent("Beto Lima");
  });

  it("'Convidar pessoa' tem o tamanho padrão do botão, não o compacto", () => {
    montar();
    expect(screen.getByRole("button", { name: "Convidar pessoa" })).toHaveAttribute("data-tamanho", "padrao");
  });
});

describe("TeamSettings no celular", () => {
  const original = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = ((consulta: string) => ({
      matches: consulta === "(max-width: 899px)",
      media: consulta,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    window.matchMedia = original;
  });

  const item = (nome: string) => screen.getAllByTestId("usuario-linha").find((l) => l.textContent?.includes(nome)) as HTMLElement;

  it("os canais viram um botão só de ícone, 'Canais de <nome>', que abre o mesmo seletor; o nome e a situação ficam inteiros", async () => {
    montar();
    const beto = item("Beto Lima");
    const botao = within(beto).getByRole("button", { name: "Canais de Beto Lima" });
    expect(botao).toHaveAttribute("data-testid", "usuario-canais");
    expect(beto).not.toHaveTextContent("Todos os canais");
    expect(beto).toHaveTextContent("Beto Lima");
    expect(beto).toHaveTextContent("Ativo");
    fireEvent.click(botao);
    expect(await screen.findByText("Sem nenhum marcado, atende todos os canais.")).toBeInTheDocument();
  });

  it("o menu da linha troca o papel de membros e reserva administrador ao master", async () => {
    montar();
    await escolherNoMenu("Beto Lima", "Mudar para gerente");
    expect(equipe.changeRole.mutate).toHaveBeenCalledWith({ userId: "beto", papel: "gerente" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Ações para Ana Souza" }), { key: "Enter" });
    await screen.findByRole("menuitem", { name: "Desativar" });
    expect(screen.queryByRole("menuitem", { name: /^Mudar para/ })).toBeNull();
  });

  it("no computador, o menu não traz a troca de papel (ela está na coluna)", async () => {
    window.matchMedia = original;
    montar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Ações para Beto Lima" }), { key: "Enter" });
    await screen.findByRole("menuitem", { name: "Desativar" });
    expect(screen.queryByRole("menuitem", { name: /^Mudar para/ })).toBeNull();
  });
});
