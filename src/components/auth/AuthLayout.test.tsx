import type { ReactElement } from "react";
import { act, fireEvent, render as renderBase, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { esquecerConvite } from "@/lib/convite";
import { AVISO_DA_ENTRADA, guardarMotivoDaEntrada, type MotivoDaEntrada } from "@/lib/entrada";
import { devolverJanela, instalarWaapi, simularJanela, simularMovimentoReduzido } from "@/test/palcoDeTeste";
import { AuthLayout } from "./AuthLayout";
import { esquecerEnvios } from "./confirmacao";

// O que as telas de conta fazem, nas duas marcas. O desenho e o movimento do palco de cada uma
// estão em PalcoConta.test.tsx.

const primeiroAcesso = vi.hoisted(() => ({ valor: false }));
const auth = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn() }));
const navigate = vi.hoisted(() => vi.fn());
const voo = vi.hoisted(() => ({
  ativo: false,
  pousar: vi.fn(),
  voar: vi.fn(() => Promise.resolve()),
  mudarEstado: vi.fn(),
  legenda: vi.fn(),
  soltar: vi.fn(),
}));

vi.mock("@/hooks/usePrimeiroAcesso", () => ({
  usePrimeiroAcesso: () => ({ primeiroAcesso: primeiroAcesso.valor, carregando: false }),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
const resetPasswordForEmail = vi.hoisted(() => vi.fn(() => Promise.resolve({ error: null as null | { message: string } })));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { resetPasswordForEmail }, functions: { invoke } },
}));
vi.mock("react-router-dom", async (original) => ({
  ...(await original<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));
const reenviar = vi.hoisted(() => vi.fn());
vi.mock("./confirmacao", async (original) => ({
  ...(await original<typeof import("./confirmacao")>()),
  reenviarConfirmacao: reenviar,
}));
vi.mock("@/components/via/simbolo", async (original) => ({
  ...(await original<typeof import("@/components/via/simbolo")>()),
  useVooSimbolo: () => voo,
}));

const CONVITE = "aaaaaaaa-0000-4000-8000-000000000001";

let queryClient: QueryClient;

/** O cadastro marca o primeiro acesso como resolvido no cache do React Query. */
function render(ui: ReactElement) {
  return renderBase(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

function digitar(testId: string, valor: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value: valor } });
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  resetPasswordForEmail.mockClear();
  invoke.mockReset();
  esquecerConvite();
  guardarMotivoDaEntrada(null);
  window.history.replaceState(null, "", "/auth");
  primeiroAcesso.valor = false;
  auth.signIn.mockReset();
  auth.signUp.mockReset();
  navigate.mockReset();
  voo.pousar.mockReset();
  voo.legenda.mockReset();
  reenviar.mockReset().mockResolvedValue({ ok: true });
  esquecerEnvios();
  simularMovimentoReduzido(false);
  instalarWaapi();
});

afterEach(devolverJanela);

describe("tela de /auth", () => {
  it("instância nova abre em Criar conta, como administrador", () => {
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    expect(screen.getByTestId("auth-palco")).toHaveAttribute("data-identidade", "via");
    expect(screen.getByTestId("auth-primeiro-acesso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Crie a conta de administrador" })).toBeInTheDocument();
    expect(screen.getByTestId("auth-criar")).toHaveTextContent("Criar conta");
    expect(screen.getByTestId("auth-nome")).toBeInTheDocument();
    expect(screen.getByTestId("auth-email")).toHaveValue("admin@example.com");
    expect(screen.getByTestId("auth-email")).toHaveAttribute("readonly");
  });

  it("a troca do convite já usado não mexe no foco; a que a pessoa pede leva o foco ao título novo", async () => {
    simularJanela((consulta) => consulta === "(min-width: 1024px)");
    window.history.replaceState(null, "", `/auth?convite=${CONVITE}`);
    invoke.mockResolvedValue({ data: { convite: { situacao: "aceito" } }, error: null });
    render(<AuthLayout />);
    expect(screen.getByRole("heading", { name: "Crie sua conta" })).toBeInTheDocument();

    // A resposta do convite chega logo depois, e Criar conta vira Entrar sozinho: a pessoa
    // não pediu a troca, então o foco não sai do lugar.
    const titulo = await screen.findByRole("heading", { name: "Entre na sua conta" });
    expect(document.activeElement).not.toBe(titulo);

    expect(screen.queryByTestId("auth-trocar-criar")).toBeNull();
  });

  it("instância com gente mostra apenas Entrar e aceita o usuário master", async () => {
    auth.signIn.mockResolvedValue({ isApproved: true, isActive: true });
    render(<AuthLayout />);
    expect(screen.getByTestId("auth-login")).toBeInTheDocument();
    expect(screen.queryByTestId("auth-trocar-criar")).toBeNull();
    digitar("auth-email", "admin");
    digitar("auth-senha", "segredo1");
    fireEvent.click(screen.getByTestId("auth-entrar"));
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledWith("admin@example.com", "segredo1"));
  });

  it("a lista da senha aparece antes de digitar, logo sob o campo, e marca cada item a cada tecla", () => {
    primeiroAcesso.valor = true;
    render(<AuthLayout />);
    const lista = screen.getByTestId("auth-regras");
    const itens = () => within(lista).getAllByRole("listitem");
    const marcados = () => itens().filter((li) => li.hasAttribute("data-ok")).map((li) => li.getAttribute("data-regra"));

    expect(screen.getByText("A senha precisa ter")).toBeInTheDocument();
    expect(itens().map((li) => li.textContent)).toEqual(["6 caracteres ou mais, falta."]);
    expect(marcados()).toEqual([]);
    // Logo depois do campo Senha e antes de "Confirme a senha".
    const senha = screen.getByTestId("auth-senha");
    expect(senha.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lista.compareDocumentPosition(screen.getByTestId("auth-confirmar")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Sem anúncio a cada tecla.
    expect(lista.closest("[aria-live]")).toBeNull();

    digitar("auth-senha", "abc");
    expect(marcados()).toEqual([]);
    digitar("auth-senha", "abc1");
    expect(marcados()).toEqual([]);
    digitar("auth-senha", "Segredo1!");
    expect(marcados()).toEqual(["tamanho"]);
    expect(itens()[0]).toHaveTextContent("6 caracteres ou mais, feito");
  });

  it("Criar conta fica desligado com a senha curta e liga com seis caracteres; o Entrar não tem a lista", () => {
    primeiroAcesso.valor = true;
    render(<AuthLayout />);
    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "curta");
    digitar("auth-confirmar", "curta");
    expect(screen.getByTestId("auth-criar")).toBeDisabled();
    fireEvent.click(screen.getByTestId("auth-criar"));
    expect(auth.signUp).not.toHaveBeenCalled();

    // A senha válida sem a confirmação ainda não liga.
    digitar("auth-confirmar", "");
    digitar("auth-senha", "123456");
    expect(screen.getByTestId("auth-criar")).toBeDisabled();
    digitar("auth-confirmar", "123456");
    expect(screen.getByTestId("auth-criar")).toBeEnabled();

    fireEvent.click(screen.getByTestId("auth-trocar-entrar"));
    expect(screen.queryByTestId("auth-regras")).toBeNull();
  });

  it("Entrar com a senha errada mostra o aviso com o remédio e marca a senha", async () => {
    auth.signIn.mockResolvedValue({ error: "Invalid login credentials" });
    render(<AuthLayout />);

    digitar("auth-email", "ana@empresa.com.br");
    digitar("auth-senha", "errada");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    expect(await screen.findByText("E-mail ou senha não conferem. Confira os dois e tente de novo.")).toBeInTheDocument();
    expect(screen.getByTestId("auth-senha")).toHaveAttribute("aria-invalid", "true");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("Entrar aprovado com movimento reduzido vai direto para /, sem passagem", async () => {
    simularMovimentoReduzido(true);
    auth.signIn.mockResolvedValue({ isApproved: true, isActive: true });
    render(<AuthLayout />);

    digitar("auth-email", "ana@empresa.com.br");
    digitar("auth-senha", "segredo1");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/", { replace: true }));
    expect(navigate).not.toHaveBeenCalledWith("/dashboard", expect.anything());
  });

  it("enquanto entra, o botão gira e a troca de tela fica travada", async () => {
    auth.signIn.mockReturnValue(new Promise(() => {}));
    primeiroAcesso.valor = true;
    render(<AuthLayout />);
    fireEvent.click(screen.getByTestId("auth-trocar-entrar"));
    expect(screen.getByTestId("auth-trocar-criar").closest("[inert]")).toBeNull();

    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "segredo1");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    expect(screen.getByTestId("auth-entrar")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("auth-entrar")).toHaveTextContent("Entrando");
    // Sair no meio deixaria a sessão aberta numa tela do login.
    expect(screen.getByTestId("auth-trocar-criar").closest("[inert]")).not.toBeNull();
  });

  it("Entrar pendente vai para /pending-approval sem passagem", async () => {
    auth.signIn.mockResolvedValue({ isApproved: false, isActive: true });
    render(<AuthLayout />);

    digitar("auth-email", "ana@empresa.com.br");
    digitar("auth-senha", "segredo1");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/pending-approval", { replace: true }));
    expect(screen.getByTestId("auth-palco")).not.toHaveAttribute("data-fase", "fim");
  });

  it("Criar conta com movimento reduzido vai direto para /setup, sem voo", async () => {
    simularMovimentoReduzido(true);
    auth.signUp.mockResolvedValue({ pending: true, isApproved: true });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/setup", { replace: true }));
    expect(voo.pousar).not.toHaveBeenCalled();
  });

  it("Criar conta pendente de aprovação vai para /pending-approval", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: false });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/pending-approval", { replace: true }));
    expect(voo.pousar).not.toHaveBeenCalled();
  });

  it("Criar conta que precisa de confirmação mostra 'Confira seu e-mail'", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: undefined });
    const segurar = vi.fn();
    primeiroAcesso.valor = true;
    render(<AuthLayout aoSegurar={segurar} />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByRole("heading", { name: "Confira seu e-mail" })).toBeInTheDocument();
    expect(segurar).toHaveBeenLastCalledWith(false);
    expect(navigate).not.toHaveBeenCalled();
    // Sem saber a aprovação, o cartão não fala do admin.
    expect(screen.queryByText("Confirme o e-mail. Depois, um administrador libera a sua entrada.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("auth-ir-entrar"));
    expect(screen.getByTestId("auth-email")).toHaveValue("admin@example.com");
  });

  it("do Criar conta para o Entrar logo depois: o link que acabou de sair não sai de novo", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: undefined, confirmarEmail: true });
    auth.signIn.mockResolvedValue({ emailNaoConfirmado: true });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));
    await screen.findByRole("heading", { name: "Confira seu e-mail" });
    fireEvent.click(screen.getByTestId("auth-ir-entrar"));

    digitar("auth-senha", "segredo1");
    await act(async () => {
      fireEvent.click(screen.getByTestId("auth-entrar"));
    });
    expect(await screen.findByRole("heading", { name: "Confira seu e-mail" })).toBeInTheDocument();
    expect(reenviar).not.toHaveBeenCalled();
    expect(screen.getByTestId("auth-confira-email")).toHaveTextContent("há pouco");
  });

  it("conta sem sessão e já aprovada: mostra 'Confira seu e-mail' (antes ia para /setup sem sessão)", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: true, confirmarEmail: true });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByRole("heading", { name: "Confira seu e-mail" })).toBeInTheDocument();
    expect(screen.queryByText("Confirme o e-mail. Depois, um administrador libera a sua entrada.")).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("conta sem sessão que também espera o admin: o cartão diz os dois passos e não vai para a espera", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: false, confirmarEmail: true });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByRole("heading", { name: "Confira seu e-mail" })).toBeInTheDocument();
    expect(screen.getByText("Confirme o e-mail. Depois, um administrador libera a sua entrada.")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("quem repete o cadastro com outra senha lê, no cartão, qual delas vale", async () => {
    auth.signUp.mockResolvedValue({ pending: true, confirmarEmail: true, senhaDeAntes: true });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo2!");
    digitar("auth-confirmar", "Segredo2!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByRole("heading", { name: "Confira seu e-mail" })).toBeInTheDocument();
    expect(screen.getByText(/vale a senha daquela vez/)).toBeInTheDocument();
  });

  it("senhas diferentes no Criar conta param no campo de confirmação", async () => {
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo2!");
    await act(async () => {
      fireEvent.click(screen.getByTestId("auth-criar"));
    });

    expect(screen.getByText("As senhas não são iguais. Digite a mesma senha nos dois campos.")).toBeInTheDocument();
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("Entrar com erro solta o /auth (aoSegurar(false)) depois de segurar", async () => {
    auth.signIn.mockResolvedValue({ error: "Invalid login credentials" });
    const segurar = vi.fn();
    render(<AuthLayout aoSegurar={segurar} />);

    digitar("auth-email", "ana@empresa.com.br");
    digitar("auth-senha", "errada");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    await waitFor(() => expect(segurar).toHaveBeenLastCalledWith(false));
    expect(segurar.mock.calls.map((c) => c[0])).toEqual([true, false]);
    // O foco volta para a senha (e o tempo do foco não vaza para o próximo teste).
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("auth-senha")));
  });

  it("Entrar com a conta desativada diz o remédio", async () => {
    auth.signIn.mockResolvedValue({ error: "Sua conta foi desativada." });
    render(<AuthLayout />);

    digitar("auth-email", "ana@empresa.com.br");
    digitar("auth-senha", "segredo1");
    fireEvent.click(screen.getByTestId("auth-entrar"));

    expect(
      await screen.findByText("Sua conta foi desativada. Fale com quem administra o Flow CRM."),
    ).toBeInTheDocument();
  });

  it("Esqueceu a senha? manda o link com o redirectTo da senha nova e anuncia o envio", async () => {
    render(<AuthLayout />);

    digitar("auth-email", "  ana@empresa.com.br ");
    const esqueci = screen.getByTestId("auth-esqueci");
    esqueci.focus();
    fireEvent.click(esqueci);

    await waitFor(() =>
      expect(resetPasswordForEmail).toHaveBeenCalledWith("ana@empresa.com.br", {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      }),
    );
    const anuncio =
      "Enviamos um link para ana@empresa.com.br. Abra o link para criar uma senha nova. Se não chegar em alguns minutos, olhe a caixa de spam.";
    await waitFor(() => expect(screen.getAllByRole("status").some((r) => r.textContent === anuncio)).toBe(true));
    // O botão nunca fica `disabled` por causa do envio: o foco continua nele.
    expect(esqueci).not.toBeDisabled();
    expect(document.activeElement).toBe(esqueci);
  });

  it("Esqueceu a senha? sem e-mail pede o e-mail e não manda nada", async () => {
    render(<AuthLayout />);
    fireEvent.click(screen.getByTestId("auth-esqueci"));
    expect(await screen.findByText("Escreva o seu e-mail aqui para receber o link de senha nova.")).toBeInTheDocument();
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("Esqueceu a senha? vem depois do campo de senha na ordem do Tab", () => {
    render(<AuthLayout />);
    const senha = screen.getByTestId("auth-senha");
    const esqueci = screen.getByTestId("auth-esqueci");
    const email = screen.getByTestId("auth-email");
    expect(email.compareDocumentPosition(senha) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(senha.compareDocumentPosition(esqueci) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a lista da senha descreve o campo para o leitor de tela, junto com o erro do servidor", async () => {
    primeiroAcesso.valor = true;
    // A cópia pediu mais que 8 no painel: o número vem do servidor.
    auth.signUp.mockResolvedValue({ error: "Password should be at least 12 characters." });
    render(<AuthLayout />);

    const senha = screen.getByTestId("auth-senha");
    // O campo é descrito pelo bloco inteiro: o título "A senha precisa ter" e os itens, cada um com ponto.
    const lista = screen.getByTestId("auth-regras-descricao");
    expect(lista.id).toBeTruthy();
    expect(senha.getAttribute("aria-describedby")?.split(" ")).toEqual([lista.id]);
    expect(lista.textContent).toMatch(/^A senha precisa ter6 caracteres ou mais, falta\./);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByText("A senha precisa de pelo menos 12 caracteres.")).toBeInTheDocument();
    expect(senha).toHaveAttribute("aria-invalid", "true");
    const ids = senha.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids).toContain("su-pass-erro");
    expect(ids).toContain(lista.id);
    // Espera o foco voltar à senha: o tempo do foco não vaza para depois do teste.
    await waitFor(() => expect(document.activeElement).toBe(senha));
  });

  it("Criar conta manda o nome e o e-mail aparados e marca o primeiro acesso como resolvido", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: false });
    primeiroAcesso.valor = true;
    queryClient.setQueryData(["primeiro-acesso"], true);
    render(<AuthLayout />);

    digitar("auth-nome", "  Ana Souza ");
    digitar("auth-email", "admin@example.com  ");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith("Ana Souza", "admin@example.com", "Segredo1!"));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/pending-approval", { replace: true }));
    expect(queryClient.getQueryData(["primeiro-acesso"])).toBe(false);
  });

  it("Criar conta com a validação do cadastro fora do ar não mostra texto técnico", async () => {
    auth.signUp.mockResolvedValue({
      error: "Falha ao validar cadastro. Esta parte ainda não foi publicada neste projeto. Publique o app no Lovable e tente de novo.",
    });
    primeiroAcesso.valor = true;
    render(<AuthLayout />);

    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "admin@example.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));

    expect(await screen.findByText("Não deu para criar a conta agora. Tente de novo em instantes.")).toBeInTheDocument();
    expect(screen.queryByText(/publicada/)).toBeNull();
  });
});

describe("tela de /auth para quem não pediu para sair", () => {
  it.each(Object.keys(AVISO_DA_ENTRADA) as MotivoDaEntrada[])("%s: o Entrar diz por quê", (motivo) => {
    guardarMotivoDaEntrada(motivo);
    render(<AuthLayout />);
    expect(screen.getByText(AVISO_DA_ENTRADA[motivo])).toBeInTheDocument();
    expect(screen.queryByTestId("auth-trocar-criar")).toBeNull();
  });
});

describe("tela de /auth com o link de convite", () => {
  function abrir(convite: unknown) {
    invoke.mockResolvedValue({ data: { convite }, error: null });
    window.history.replaceState(null, "", `/auth?convite=${CONVITE}`);
    render(<AuthLayout />);
  }

  it("aberto: Criar conta com quem convidou, a empresa e o e-mail que não muda; o cadastro leva o convite", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: true });
    abrir({ situacao: "aberto", email: "ana@fora.com", empresa: "Clínica Sol", convidou: "Bia Lima" });

    expect(await screen.findByText("Bia Lima convidou você para a equipe da empresa Clínica Sol. Escolha uma senha e entre.")).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("validate-signup", { body: { convite: CONVITE } });
    expect(window.location.search).toBe("");
    const email = screen.getByTestId("auth-email");
    expect(email).toHaveValue("ana@fora.com");
    expect(email).toHaveAttribute("readonly");
    expect(email).toHaveAccessibleDescription("O convite vale para este e-mail.");

    digitar("auth-nome", "Ana Souza");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith("Ana Souza", "ana@fora.com", "Segredo1!", CONVITE));
  });

  it("sem o nome da empresa ou de quem convidou, a frase continua inteira", async () => {
    abrir({ situacao: "aberto", email: "ana@fora.com", empresa: null, convidou: null });
    expect(await screen.findByText("Você recebeu um convite para a equipe. Escolha uma senha e entre.")).toBeInTheDocument();
  });

  it("já usado: vai para Entrar e diz por quê", async () => {
    abrir({ situacao: "aceito" });
    expect(await screen.findByTestId("auth-entrar")).toBeInTheDocument();
    expect(screen.getByText(/Este convite já foi usado\. Se foi por você, entre/)).toBeInTheDocument();
  });

  it.each([
    ["vencido", { situacao: "vencido" }, "Este convite venceu. Peça um novo para quem convidou você."],
    ["cancelado", { situacao: "cancelado" }, "Este convite foi cancelado. Peça um novo para quem convidou você."],
    ["errado", null, "Este link de convite não está certo. Peça um novo para quem convidou você."],
  ])("%s: avisa e bloqueia o cadastro sem convite", async (_, convite, texto) => {
    abrir(convite);
    expect(await screen.findByText(texto)).toBeInTheDocument();
    expect(screen.queryByTestId("auth-criar")).toBeNull();
    expect(screen.queryByTestId("auth-trocar-criar")).toBeNull();
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("sem resposta do servidor: o formulário de sempre, e o convite vai no cadastro para ele conferir", async () => {
    auth.signUp.mockResolvedValue({ pending: true, isApproved: true });
    invoke.mockResolvedValue({ data: null, error: new Error("fora do ar") });
    window.history.replaceState(null, "", `/auth?convite=${CONVITE}`);
    render(<AuthLayout />);
    digitar("auth-nome", "Ana Souza");
    digitar("auth-email", "ana@fora.com");
    digitar("auth-senha", "Segredo1!");
    digitar("auth-confirmar", "Segredo1!");
    fireEvent.click(screen.getByTestId("auth-criar"));
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledWith("Ana Souza", "ana@fora.com", "Segredo1!", CONVITE));
  });
});
