import { useContext, useState } from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContextValue } from "@/types/auth";
import { ERRO_EMAIL_JA_CADASTRADO, traduzirErroConta } from "@/components/auth/erros";
import { AuthContext } from "@/contexts/auth-context";
import { esquecerConvite } from "@/lib/convite";
import { guardarMotivoDaEntrada, motivoDaEntrada } from "@/lib/entrada";
import { AuthProvider, ESPERA_MINIMA_CHECAGEM_MS, INTERVALO_CHECAGEM_MS, PRAZO_DO_SAIR_MS } from "./AuthContext";

const banco = vi.hoisted(() => ({
  invoke: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  updateUser: vi.fn(),
  removeItem: vi.fn(),
  /** O aviso que o cliente do Supabase manda quando a sessão muda. */
  avisar: (() => {}) as (evento: string, sessao: unknown) => void,
  sessao: { access_token: "tok", user: { id: "u1" } } as unknown,
  /** O que o banco devolve em cada leitura da conta, na ordem; a última vale daí em diante. */
  contas: [] as { perfil: unknown; papel?: string; erro?: unknown }[],
  leituras: 0,
}));

const ganhouDono = vi.hoisted(() => vi.fn());
vi.mock("@/lib/medicao", () => ({ ganhouDono }));

const contaAtual = () => banco.contas[Math.min(banco.leituras, banco.contas.length - 1)] ?? { perfil: null };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: banco.sessao } }),
      onAuthStateChange: (avisar: typeof banco.avisar) => {
        banco.avisar = avisar;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      storage: { removeItem: banco.removeItem },
      storageKey: "sb-exemplo-auth-token",
      signOut: banco.signOut,
      getUser: banco.getUser,
      signInWithPassword: banco.signInWithPassword,
      signUp: banco.signUp,
      updateUser: banco.updateUser,
    },
    functions: { invoke: banco.invoke },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => {
            const { perfil, erro } = contaAtual();
            return Promise.resolve({ data: perfil, error: erro ?? null });
          },
          // Como no banco: na ordem do papel, e mais de uma linha sem limite é erro.
          order: () => {
            const ler = (limite: number) => {
              const { papel } = contaAtual();
              banco.leituras += 1;
              const linhas = (papel ? papel.split(",").sort() : []).slice(0, limite);
              return Promise.resolve(linhas.length > 1
                ? { data: null, error: { code: "PGRST116" } }
                : { data: linhas[0] ? { role: linhas[0] } : null, error: null });
            };
            return { maybeSingle: () => ler(Infinity), limit: (n: number) => ({ maybeSingle: () => ler(n) }) };
          },
        }),
      }),
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
  },
}));

const checagens = () => banco.invoke.mock.calls.filter(([nome]) => nome === "check-user-active").length;

async function esperar(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function mudarVisibilidade(estado: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => estado });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  banco.invoke.mockReset();
  banco.invoke.mockResolvedValue({ data: { active: true }, error: null });
  banco.signOut.mockReset();
  banco.signOut.mockResolvedValue({ error: null });
  banco.getUser.mockReset();
  banco.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  banco.removeItem.mockReset();
  banco.signUp.mockReset();
  guardarMotivoDaEntrada(null);
  banco.updateUser.mockReset();
  banco.updateUser.mockResolvedValue({ error: null });
  banco.sessao = { access_token: "tok", user: { id: "u1" } };
  banco.contas = [];
  banco.leituras = 0;
  ganhouDono.mockReset();
  esquecerConvite();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AuthProvider: conferência periódica da conta", () => {
  it("confere no login, a cada 5 minutos, e para ao desmontar", async () => {
    const { unmount } = render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    expect(checagens()).toBe(1);

    await esperar(INTERVALO_CHECAGEM_MS);
    expect(checagens()).toBe(2);
    await esperar(INTERVALO_CHECAGEM_MS);
    expect(checagens()).toBe(3);

    unmount();
    await esperar(INTERVALO_CHECAGEM_MS * 2);
    mudarVisibilidade("visible");
    await esperar(10);
    expect(checagens()).toBe(3);
  });

  it("ao voltar para a aba, confere no máximo uma vez por minuto", async () => {
    render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    expect(checagens()).toBe(1);

    // Volta logo depois do login: espera o minuto.
    mudarVisibilidade("visible");
    await esperar(10);
    expect(checagens()).toBe(1);

    await esperar(ESPERA_MINIMA_CHECAGEM_MS);
    mudarVisibilidade("hidden");
    await esperar(10);
    expect(checagens()).toBe(1);
    mudarVisibilidade("visible");
    await esperar(10);
    expect(checagens()).toBe(2);
  });

  it("conta desativada sai do app", async () => {
    render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    banco.invoke.mockResolvedValue({ data: { active: false }, error: null });
    await esperar(INTERVALO_CHECAGEM_MS);
    expect(banco.signOut).toHaveBeenCalled();
    expect(banco.getUser).not.toHaveBeenCalled();
    expect(motivoDaEntrada()).toBe("desativada");
  });
});

describe("AuthProvider: token recusado pelo servidor", () => {
  const recusado = { data: { active: true, unauthenticated: true }, error: null };

  async function checarComErro(erro: unknown) {
    render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    banco.invoke.mockResolvedValue(recusado);
    banco.getUser.mockResolvedValue({ data: { user: null }, error: erro });
    await esperar(INTERVALO_CHECAGEM_MS);
  }

  it("sessão encerrada em outro aparelho: sai só neste aparelho e avisa", async () => {
    await checarComErro({ name: "AuthSessionMissingError", status: 400 });
    expect(banco.getUser).toHaveBeenCalled();
    expect(banco.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(motivoDaEntrada()).toBe("sessao");
  });

  it("conta banida (403 user_banned): sai e avisa", async () => {
    await checarComErro({ name: "AuthApiError", status: 403, code: "user_banned" });
    expect(banco.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(motivoDaEntrada()).toBe("sessao");
  });

  it("token inválido (401): sai", async () => {
    await checarComErro({ name: "AuthApiError", status: 401, code: "bad_jwt" });
    expect(banco.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("erro de rede ou servidor fora do ar não derruba ninguém", async () => {
    await checarComErro({ name: "AuthRetryableFetchError", status: 0 });
    expect(banco.getUser).toHaveBeenCalled();
    expect(banco.signOut).not.toHaveBeenCalled();
    expect(motivoDaEntrada()).toBeNull();

    banco.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthApiError", status: 500 } });
    await esperar(INTERVALO_CHECAGEM_MS);
    expect(banco.signOut).not.toHaveBeenCalled();
  });

  it("o Auth ainda aceita a sessão: fica no app", async () => {
    render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    banco.invoke.mockResolvedValue(recusado);
    await esperar(INTERVALO_CHECAGEM_MS);
    expect(banco.getUser).toHaveBeenCalled();
    expect(banco.signOut).not.toHaveBeenCalled();
  });

  it("resposta normal não consulta o Auth", async () => {
    render(<AuthProvider><div /></AuthProvider>);
    await esperar(10);
    await esperar(INTERVALO_CHECAGEM_MS);
    expect(banco.getUser).not.toHaveBeenCalled();
  });
});

describe("AuthProvider: sair e trocar de pessoa", () => {
  const sessao = (id: string) => ({ access_token: `t-${id}`, user: { id } });
  const trocou = vi.fn();
  let auth: AuthContextValue | undefined;
  /** Uma tela que guarda o que leu enquanto está montada, como as do CRM. */
  function Tela() {
    auth = useContext(AuthContext);
    const [leu] = useState(auth?.user?.id ?? "ninguém");
    return <p>tela de {leu}</p>;
  }

  async function montar() {
    trocou.mockReset();
    render(<AuthProvider aoTrocarDePessoa={trocou}><Tela /></AuthProvider>);
    await esperar(10);
    return auth!;
  }
  const avisar = (evento: string, s: unknown) => act(async () => banco.avisar(evento, s));

  it("o servidor responde: sai, esquece o que a pessoa leu, e o Entrar não diz nada", async () => {
    const a = await montar();
    banco.signOut.mockImplementation(async () => {
      banco.avisar("SIGNED_OUT", null);
      return { error: null };
    });
    await act(() => a.signOut());
    expect(auth!.user).toBeNull();
    expect(banco.removeItem).not.toHaveBeenCalled();
    expect(trocou).toHaveBeenCalledTimes(1);
    expect(motivoDaEntrada()).toBeNull();
  });

  it("sem internet: o Supabase não apaga a sessão, e a pessoa sai do mesmo jeito", async () => {
    const a = await montar();
    banco.signOut.mockResolvedValue({ error: { name: "AuthRetryableFetchError", status: 0 } });
    await act(() => a.signOut());
    expect(banco.removeItem).toHaveBeenCalledWith("sb-exemplo-auth-token");
    expect(auth!.user).toBeNull();
    expect(motivoDaEntrada()).toBeNull();
  });

  it("servidor que não responde: espera pouco e sai", async () => {
    const a = await montar();
    banco.signOut.mockReturnValue(new Promise(() => {}));
    let saiu = false;
    void a.signOut().then(() => { saiu = true; });
    await esperar(PRAZO_DO_SAIR_MS - 1);
    expect(saiu).toBe(false);
    await esperar(10);
    expect(saiu).toBe(true);
    expect(auth!.user).toBeNull();
  });

  it("a sessão acabou sozinha, ou em outra aba: o Entrar diz por quê, até alguém entrar", async () => {
    await montar();
    await avisar("SIGNED_OUT", null);
    expect(motivoDaEntrada()).toBe("sessao");
    await avisar("SIGNED_IN", sessao("u1"));
    expect(motivoDaEntrada()).toBeNull();
  });

  it("outra pessoa entrou em outra aba: a tela começa de novo, sem o perfil nem as leituras da primeira", async () => {
    banco.contas = [{ perfil: { id: "u1", is_active: true, is_approved: true }, papel: "admin" }, { perfil: null, erro: { message: "fora do ar" } }];
    await montar();
    expect(auth!.isAdmin).toBe(true);
    expect(screen.getByText("tela de ninguém")).toBeInTheDocument();
    await avisar("SIGNED_IN", sessao("u2"));
    expect(trocou).toHaveBeenCalledTimes(1);
    expect(screen.getByText("tela de u2")).toBeInTheDocument();
    expect(auth).toMatchObject({ isAdmin: false, profile: null, profileSettled: false });
  });

  it("entrar, renovar a sessão e voltar para a aba não apagam nada", async () => {
    banco.sessao = null;
    await montar();
    await avisar("SIGNED_IN", sessao("u1"));
    await avisar("TOKEN_REFRESHED", sessao("u1"));
    await avisar("SIGNED_IN", sessao("u1"));
    expect(trocou).not.toHaveBeenCalled();
    expect(screen.getByText("tela de ninguém")).toBeInTheDocument();
  });
});

describe("AuthProvider: e-mail por confirmar", () => {
  let auth: AuthContextValue | undefined;
  function Pegar() {
    auth = useContext(AuthContext);
    return null;
  }

  async function montar() {
    render(<AuthProvider><Pegar /></AuthProvider>);
    await esperar(10);
    return auth!;
  }

  it("signIn recusado só pelo e-mail por confirmar devolve emailNaoConfirmado, sem erro", async () => {
    const a = await montar();
    banco.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: { code: "email_not_confirmed", message: "Email not confirmed" } });
    expect(await a.signIn("ana@empresa.com.br", "segredo1")).toEqual({ emailNaoConfirmado: true });
    // A versão antiga do Auth manda só a mensagem.
    banco.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: { message: "Email not confirmed" } });
    expect(await a.signIn("ana@empresa.com.br", "segredo1")).toEqual({ emailNaoConfirmado: true });
  });

  it("os outros erros do signIn continuam como erro", async () => {
    const a = await montar();
    banco.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: { code: "invalid_credentials", message: "Invalid login credentials" } });
    expect(await a.signIn("ana@empresa.com.br", "errada1")).toEqual({ error: "Invalid login credentials" });
  });

  it("signUp sem sessão pede a confirmação do e-mail; com sessão, não", async () => {
    const a = await montar();
    banco.invoke.mockImplementation((nome: string) =>
      Promise.resolve({ data: nome === "validate-signup" ? { allowed: true } : { active: true }, error: null }),
    );
    banco.signUp.mockResolvedValue({ data: { user: { id: "novo" }, session: null }, error: null });
    expect(await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1")).toMatchObject({ pending: true, confirmarEmail: true });
    banco.signUp.mockResolvedValue({ data: { user: { id: "novo" }, session: { access_token: "t" } }, error: null });
    expect(await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1")).toMatchObject({ pending: true, confirmarEmail: false });
  });

  it("quem repete o cadastro antes de abrir o link: a tela sabe que vale a primeira senha", async () => {
    const a = await montar();
    banco.invoke.mockResolvedValue({ data: { allowed: true, active: true }, error: null });
    banco.updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
    const criada = "2026-12-22T12:00:00Z";
    const deNovo = { id: "novo", created_at: criada, confirmation_sent_at: "2026-12-22T12:05:00Z" };
    banco.signUp.mockResolvedValue({ data: { user: deNovo, session: null }, error: null });
    expect((await a.signUp("Ana Souza", "ana@empresa.com.br", "segunda1")).senhaDeAntes).toBe(true);
    expect(banco.updateUser).not.toHaveBeenCalled();

    // O projeto deixou de pedir a confirmação e ela já entrou: a senha de agora é gravada.
    const confirmada = { id: "novo", created_at: criada, email_confirmed_at: "2026-12-22T12:05:00Z" };
    banco.signUp.mockResolvedValue({ data: { user: confirmada, session: { access_token: "t" } }, error: null });
    await a.signUp("Ana Souza", "ana@empresa.com.br", "segunda1");
    expect(banco.updateUser).toHaveBeenCalledWith({ password: "segunda1" });
  });

  it("no primeiro cadastro não há senha de antes", async () => {
    const a = await montar();
    banco.invoke.mockResolvedValue({ data: { allowed: true, active: true }, error: null });
    banco.updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
    const user = { id: "novo", created_at: "2026-12-22T12:00:00Z", email_confirmed_at: "2026-12-22T12:00:00Z" };
    banco.signUp.mockResolvedValue({ data: { user, session: { access_token: "t" } }, error: null });
    expect((await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1")).senhaDeAntes).toBe(false);
    expect(banco.updateUser).not.toHaveBeenCalled();
  });

  it("signUp sem sessão já diz se um administrador precisa liberar depois da confirmação", async () => {
    const a = await montar();
    banco.signUp.mockResolvedValue({ data: { user: { id: "novo" }, session: null }, error: null });
    banco.invoke.mockResolvedValue({ data: { allowed: true, aprovacao: true }, error: null });
    expect((await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1")).isApproved).toBe(false);
    banco.invoke.mockResolvedValue({ data: { allowed: true, aprovacao: false }, error: null });
    expect((await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1")).isApproved).toBeUndefined();
  });

  it("signUp com e-mail que já tem conta: o Auth não dá erro nem manda o link, e a tela precisa dizer", async () => {
    const a = await montar();
    banco.invoke.mockResolvedValue({ data: { allowed: true }, error: null });
    banco.signUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    const { error } = await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1");
    expect(traduzirErroConta(error, "criar")).toEqual(ERRO_EMAIL_JA_CADASTRADO);
  });
});

describe("AuthProvider: a conta pronta e o convite", () => {
  const CONVITE = "aaaaaaaa-0000-4000-8000-000000000001";
  const aprovada = { perfil: { id: "u1", is_active: true, is_approved: true, crm_role: "agente" }, papel: "member" };
  const pendente = { perfil: { id: "u1", is_active: true, is_approved: false }, papel: "member" };

  let auth: AuthContextValue | undefined;
  function Pegar() {
    auth = useContext(AuthContext);
    return null;
  }
  const chamadas = (nome: string) => banco.invoke.mock.calls.filter(([n]) => n === nome);

  async function montar() {
    render(<AuthProvider><Pegar /></AuthProvider>);
    await esperar(10);
    return auth!;
  }

  it("conta sem perfil (cópia nova sem o gatilho): o servidor cria, e o app já abre com ele", async () => {
    banco.contas = [{ perfil: null }, { ...aprovada, papel: "admin" }];
    const a = await montar();
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
    expect(a).toMatchObject({ isApproved: true, isAdmin: true, profileSettled: true });
  });

  it("com os dois papéis gravados (duas abas confirmando o primeiro cadastro juntas), vale o de administrador", async () => {
    banco.contas = [{ ...aprovada, papel: "member,admin" }];
    expect(await montar()).toMatchObject({ isApproved: true, isAdmin: true, profileSettled: true });
  });

  it("a primeira conta vira a dona sem recarregar a página; a que espera aprovação não muda nada", async () => {
    banco.contas = [{ perfil: null }, { ...aprovada, papel: "admin" }];
    await montar();
    expect(ganhouDono).toHaveBeenCalledTimes(1);
    ganhouDono.mockReset();
    banco.contas = [pendente];
    banco.leituras = 0;
    await montar();
    expect(ganhouDono).not.toHaveBeenCalled();
  });

  it("banco sem resposta não é conta sem perfil: não pede para criar", async () => {
    banco.contas = [{ perfil: null, erro: { message: "fora do ar" } }];
    await montar();
    expect(chamadas("bootstrap-profile")).toHaveLength(0);
  });

  it("conta pronta ou esperando aprovação sem convite não chama o servidor", async () => {
    for (const lida of [aprovada, pendente]) {
      banco.contas = [lida];
      await montar();
    }
    expect(chamadas("bootstrap-profile")).toHaveLength(0);
  });

  it("quem já tinha conta e abriu o link: o convite entra no cadastro e a conta abre aprovada", async () => {
    window.history.replaceState(null, "", `/auth?convite=${CONVITE}&x=1#fim`);
    banco.contas = [pendente, aprovada];
    const a = await montar();
    // O id é um segredo: sai do endereço, e o resto fica.
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe("/auth?x=1#fim");
    expect(banco.updateUser).toHaveBeenCalledWith({ data: { convite: CONVITE } });
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
    expect(a.isApproved).toBe(true);
    // Usado: na próxima leitura, nada de novo.
    await act(() => a.refreshProfile());
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
  });

  it("confirmou o e-mail em outro aparelho: vale o convite que foi no cadastro", async () => {
    banco.sessao = { access_token: "tok", user: { id: "u1", user_metadata: { convite: CONVITE } } };
    banco.contas = [pendente, aprovada];
    const a = await montar();
    expect(banco.updateUser).not.toHaveBeenCalled();
    expect(a.isApproved).toBe(true);
  });

  it("com a aprovação desligada, a conta nasce aprovada e sem papel: o convite ainda é aplicado", async () => {
    banco.sessao = { access_token: "tok", user: { id: "u1", user_metadata: { convite: CONVITE } } };
    banco.contas = [{ ...aprovada, perfil: { ...aprovada.perfil, crm_role: null } }, { ...aprovada, perfil: { ...aprovada.perfil, crm_role: "gerente" } }];
    const a = await montar();
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
    expect(a.profile?.crm_role).toBe("gerente");
    // Quem já tem papel, ou é administrador, não chama de novo.
    banco.contas = [{ papel: "admin", perfil: { ...aprovada.perfil, crm_role: null } }];
    await montar();
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
  });

  it("servidor recusou ou caiu: a conta segue pendente, e o convite fica para a próxima tentativa", async () => {
    window.history.replaceState(null, "", `/auth?convite=${CONVITE}`);
    banco.contas = [pendente];
    banco.invoke.mockImplementation((nome: string) =>
      Promise.resolve(nome === "bootstrap-profile" ? { data: null, error: { message: "500" } } : { data: { active: true }, error: null }),
    );
    const a = await montar();
    expect(a.isPendingApproval).toBe(true);
    await act(() => a.refreshProfile());
    expect(chamadas("bootstrap-profile")).toHaveLength(2);
  });

  it("o cadastro leva o convite para a conferência e para a conta; sem convite, o pedido é o de sempre", async () => {
    banco.contas = [aprovada];
    const a = await montar();
    banco.invoke.mockResolvedValue({ data: { allowed: true }, error: null });
    banco.signUp.mockResolvedValue({ data: { user: { id: "novo" }, session: null }, error: null });

    await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1", CONVITE);
    expect(chamadas("validate-signup")[0][1]).toEqual({ body: { email: "ana@empresa.com.br", convite: CONVITE } });
    expect(banco.signUp.mock.calls.at(-1)![0].options.data).toEqual({ full_name: "Ana Souza", convite: CONVITE });

    await a.signUp("Ana Souza", "ana@empresa.com.br", "segredo1");
    expect(chamadas("validate-signup")[1][1]).toEqual({ body: { email: "ana@empresa.com.br" } });
    expect(banco.signUp.mock.calls.at(-1)![0].options.data).toEqual({ full_name: "Ana Souza" });
  });

  it("entrar e o evento de sessão dividem a mesma leitura: o servidor é chamado uma vez", async () => {
    banco.sessao = null;
    banco.contas = [{ perfil: null }, aprovada];
    const a = await montar();
    const pessoa = { id: "u1" };
    banco.signInWithPassword.mockResolvedValue({ data: { user: pessoa, session: { access_token: "t" } }, error: null });
    let respostas: unknown[] = [];
    await act(async () => {
      respostas = await Promise.all([a.signIn("ana@empresa.com.br", "segredo1"), a.signIn("ana@empresa.com.br", "segredo1")]);
    });
    expect(respostas).toEqual([{ isApproved: true, isActive: true }, { isApproved: true, isActive: true }]);
    expect(chamadas("bootstrap-profile")).toHaveLength(1);
  });
});
