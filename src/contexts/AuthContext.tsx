import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import type { AppRole, AuthContextValue, Profile } from "@/types/auth";
import { AuthContext } from "@/contexts/auth-context";
import { EMAIL_MASTER, MSG_CADASTRO_RESTRITO } from "../../supabase/functions/_shared/acesso-master";
import { sessaoRecusada } from "@/lib/sessaoRecusada";
import { guardarMotivoDaEntrada } from "@/lib/entrada";
import { cadastroRepetido, ehEmailNaoConfirmado } from "@/lib/confirmacaoEmail";
import { conviteDoLink, esquecerConvite } from "@/lib/convite";
import { ganhouDono } from "@/lib/medicao";
import { voltaDoEmail } from "@/lib/previa";

export const INTERVALO_CHECAGEM_MS = 5 * 60 * 1000;
export const ESPERA_MINIMA_CHECAGEM_MS = 60 * 1000;
/** Quanto o "Sair" espera o servidor antes de sair só neste aparelho. */
export const PRAZO_DO_SAIR_MS = 4000;

/** O resultado, ou null se deu erro ou passou do prazo. */
const comPrazo = <T,>(pedido: PromiseLike<T>, ms = PRAZO_DO_SAIR_MS): Promise<T | null> =>
  Promise.race([Promise.resolve(pedido).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/**
 * Tira a sessão deste aparelho sem o servidor. O `signOut` do Supabase, até com `scope: "local"`, só a
 * apaga depois da resposta dele: sem internet, quem clicava em "Sair" continuava dentro.
 */
async function esquecerSessao() {
  const { storage, storageKey } = supabase.auth as unknown as {
    storage?: { removeItem: (chave: string) => void | Promise<void> }; storageKey?: string;
  };
  for (const fim of ["", "-code-verifier", "-user"]) await storage?.removeItem(`${storageKey}${fim}`);
}

interface ContaLida {
  perfil: Profile | null;
  papel: AppRole | null;
  /** false: o banco não respondeu, e "sem perfil" não quer dizer nada. */
  leu: boolean;
}

async function lerConta(uid: string): Promise<ContaLida> {
  const [{ data: p, error }, { data: r }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    // Com dois papéis gravados, vale o de administrador. Sem o limite, a leitura daria erro e a pessoa ficaria sem nenhum.
    supabase.from("user_roles").select("role").eq("user_id", uid).order("role").limit(1).maybeSingle(),
  ]);
  return { perfil: (p as Profile) ?? null, papel: (r?.role as AppRole) ?? null, leu: !error };
}

/**
 * O servidor deixa a conta pronta (`bootstrap-profile`): cria o perfil que falta (numa cópia nova, o
 * gatilho do cadastro pode não ter rodado) e aplica o convite que a pessoa trouxe. true se mudou algo.
 */
async function prepararConta(u: User, convite: string | null): Promise<boolean> {
  try {
    // Quem já tinha a conta e abriu o link depois: o convite entra no cadastro dela agora.
    if (convite && u.user_metadata?.convite !== convite) await supabase.auth.updateUser({ data: { convite } });
    const { error } = await supabase.functions.invoke("bootstrap-profile");
    if (error) return false;
    esquecerConvite();
    return true;
  } catch {
    // Sem resposta, a conta fica como está: "Verificar de novo" tenta outra vez.
    return false;
  }
}

interface Props {
  children: ReactNode;
  /** A pessoa saiu ou outra entrou: hora de esquecer o que a primeira leu. */
  aoTrocarDePessoa?: () => void;
}

export function AuthProvider({ children, aoTrocarDePessoa }: Props) {
  // Antes de tudo: o convite do link sai do endereço e fica guardado nesta aba.
  useState(conviteDoLink);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileSettled, setProfileSettled] = useState(false);
  /** Quantas vezes uma pessoa virou outra sem passar pelo Entrar (o login foi trocado em outra aba). */
  const [trocas, setTrocas] = useState(0);
  const pessoaAtual = useRef<string | null>(null);
  /** Quem está saindo pediu para sair (ou já sabe por quê): sem aviso no Entrar. */
  const saindo = useRef(false);
  const aplicarSessao = useRef<(s: Session | null) => void>(() => {});
  const loadedFor = useRef<string | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const ultimaChecagem = useRef(0);
  const cargaEmCurso = useRef<{ uid: string; conta: Promise<Profile | null> } | null>(null);
  const aoTrocar = useRef(aoTrocarDePessoa);
  aoTrocar.current = aoTrocarDePessoa;

  /**
   * Lê o perfil e o papel de quem entrou e, se falta o perfil ou há um convite por aplicar, pede ao
   * servidor para terminar a conta antes de mostrar qualquer tela. Duas chamadas ao mesmo tempo (o
   * cadastro e o evento de sessão) dividem a mesma leitura.
   */
  const carregarConta = useCallback((u: User): Promise<Profile | null> => {
    if (cargaEmCurso.current?.uid === u.id) return cargaEmCurso.current.conta;
    const conta = (async () => {
      let lida = await lerConta(u.id);
      const doCadastro = u.user_metadata?.convite;
      const convite = conviteDoLink() ?? (typeof doCadastro === "string" ? doCadastro : null);
      // Falta aprovar ou, com a aprovação desligada, falta só o papel que o convite traz.
      const incompleta = !!lida.perfil?.is_active && (!lida.perfil.is_approved || (!lida.perfil.crm_role && lida.papel !== "admin"));
      if (lida.leu && (!lida.perfil || (incompleta && convite)) && (await prepararConta(u, convite))) {
        lida = await lerConta(u.id);
      }
      // Outra pessoa entrou enquanto esta conta era lida: o perfil é dela, não deste pedido.
      if (pessoaAtual.current && pessoaAtual.current !== u.id) return lida.perfil;
      if (lida.perfil?.is_approved) ganhouDono();
      setProfile(lida.perfil);
      setRole(lida.papel);
      return lida.perfil;
    })().finally(() => {
      if (cargaEmCurso.current?.uid === u.id) cargaEmCurso.current = null;
    });
    cargaEmCurso.current = { uid: u.id, conta };
    return conta;
  }, []);

  /** Sai da conta. Sem resposta do servidor, sai neste aparelho do mesmo jeito. */
  const sair = useCallback(async (escopo: "global" | "local" = "global") => {
    saindo.current = true;
    const resposta = await comPrazo(supabase.auth.signOut({ scope: escopo }));
    if (!resposta || resposta.error) await esquecerSessao();
    aplicarSessao.current(null);
  }, []);

  const checkActiveStatus = useCallback(async () => {
    ultimaChecagem.current = Date.now();
    try {
      // Só faz sentido com sessão viva; sem token o endpoint devolveria 401.
      const { data: { session: current } } = await supabase.auth.getSession();
      if (!current?.access_token) return;
      const { data } = await supabase.functions.invoke("check-user-active");
      // Only sign out when explicitly inactive. Unapproved users go to /pending-approval.
      if (data && data.active === false) {
        guardarMotivoDaEntrada("desativada");
        await sair();
        return;
      }
      // O servidor recusou o token (sessão encerrada em outro aparelho, conta
      // banida). Confere no Auth: sem isso a aba ficaria aberta até o JWT vencer.
      if (data?.unauthenticated) {
        const { error } = await supabase.auth.getUser();
        if (sessaoRecusada(error)) {
          guardarMotivoDaEntrada("sessao");
          await sair("local");
        }
      }
    } catch (_) { /* ignore */ }
  }, [sair]);

  useEffect(() => {
    let active = true;

    // Loading is "done" the moment the first session check resolves — NOT when the
    // profile finishes loading. The profile/role load in the background and routes
    // render optimistically, so navigation never shows a spinner.
    const settleLoading = () => {
      if (active) setIsLoading(false);
    };

    // Load profile/role at most once per user id; deferred out of the auth callback
    // per Supabase guidance (no awaiting Supabase calls inside onAuthStateChange).
    const maybeLoadProfile = (u: User) => {
      if (loadedFor.current === u.id) return;
      loadedFor.current = u.id;
      setTimeout(() => {
        if (!active) return;
        // `finally`: mesmo se a carga falhar, o app libera e cai no
        // comportamento otimista de sempre, em vez de segurar a tela.
        carregarConta(u).catch(() => null).finally(() => {
          if (active) setProfileSettled(true);
        });
        checkActiveStatus();
      }, 0);
    };

    const applySession = (sess: Session | null) => {
      const nextUser = sess?.user ?? null;
      accessTokenRef.current = sess?.access_token ?? null;
      // Keep context references stable on TOKEN_REFRESHED / tab-focus when the user
      // has not changed, so consumers don't re-render needlessly.
      setSession((prev) => (prev?.user?.id === nextUser?.id ? prev : sess));
      setUser((prev) => (prev?.id === nextUser?.id ? prev : nextUser));

      const anterior = pessoaAtual.current;
      if (anterior !== (nextUser?.id ?? null)) {
        pessoaAtual.current = nextUser?.id ?? null;
        setProfile(null); setRole(null); setProfileSettled(false); loadedFor.current = null;
        if (anterior) {
          aoTrocar.current?.();
          if (nextUser) setTrocas((n) => n + 1);
        }
      }
      if (!nextUser) return;
      saindo.current = false;
      guardarMotivoDaEntrada(null);
      maybeLoadProfile(nextUser);
    };
    aplicarSessao.current = applySession;

    const { data: sub } = supabase.auth.onAuthStateChange((evento, sess) => {
      // A sessão acabou sem ninguém clicar em "Sair" nesta aba (venceu ou foi encerrada em outro lugar).
      if (evento === "SIGNED_OUT" && !saindo.current) guardarMotivoDaEntrada("sessao");
      applySession(sess);
      // The first auth event (INITIAL_SESSION) means the session has been resolved.
      settleLoading();
    });

    // Single explicit session read as a fallback in case INITIAL_SESSION is delayed.
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      applySession(s);
      settleLoading();
    });

    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [carregarConta, checkActiveStatus]);

  // Quem foi desativado com a aba aberta sai em poucos minutos: confere de
  // tempos em tempos e quando a aba volta a ficar visível (no máximo 1x/min).
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    const intervalo = window.setInterval(() => { checkActiveStatus(); }, INTERVALO_CHECAGEM_MS);
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultimaChecagem.current < ESPERA_MINIMA_CHECAGEM_MS) return;
      checkActiveStatus();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [userId, checkActiveStatus]);

  // Mark offline on unload
  useEffect(() => {
    const handler = () => {
      if (!user) return;
      try {
        const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}`;
        const body = JSON.stringify({ status: "offline" });
        fetch(url, {
          method: "PATCH",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${accessTokenRef.current ?? ""}`,
          },
          body,
        });
      } catch {
        // Best-effort: roda no beforeunload, quando a aba já está fechando.
        // Falhar aqui não tem tratamento útil nem tela para mostrar erro.
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [user]);

  const signIn: AuthContextValue["signIn"] = async (email, password) => {
    const { error, data } = await supabase.auth.signInWithPassword({ email, password });
    // E-mail por confirmar não é erro de quem digitou: a tela mostra "Confira seu e-mail".
    if (error && ehEmailNaoConfirmado(error)) return { emailNaoConfirmado: true };
    if (error) return { error: error.message };
    if (!data.user) return { error: "Falha no login." };

    // Fetch approval/active state immediately so caller can route correctly.
    const prof = await carregarConta(data.user).catch(() => null);
    const isActive = prof ? !!prof.is_active : true;
    const isApproved = prof ? !!prof.is_approved : false;

    if (!isActive) {
      await sair();
      return { error: "Sua conta foi desativada." };
    }

    await supabase.from("profiles").update({ status: "online" }).eq("id", data.user.id);
    return { isApproved, isActive };
  };

  const signUp: AuthContextValue["signUp"] = async (fullName, email, password, convite = null) => {
    if (email.trim().toLowerCase() !== EMAIL_MASTER && !convite) return { error: MSG_CADASTRO_RESTRITO };
    const { data: vd, error: vErr } = await supabase.functions.invoke("validate-signup", {
      body: convite ? { email, convite } : { email },
    });
    if (vErr) return { error: (await erroDeFunction(vErr, "Falha ao validar cadastro.")).message };
    if (vd && vd.allowed === false) return { error: vd.message ?? "Cadastro não permitido." };

    const { data: signUpData, error } = await supabase.auth.signUp({
      email, password,
      // O convite vai no cadastro da conta: vale mesmo que a pessoa confirme o e-mail em outro aparelho.
      options: { emailRedirectTo: voltaDoEmail("/"), data: { full_name: fullName, ...(convite ? { convite } : {}) } },
    });
    if (error) return { error: error.message };
    // Para não revelar quem tem conta, o Auth não dá erro no e-mail repetido: devolve uma pessoa sem
    // identidades e não manda o link. Aqui dizer é melhor: ela esperaria um e-mail que não vem.
    if (signUpData.user?.identities?.length === 0) return { error: "User already registered" };
    esquecerConvite();

    const hasSession = !!signUpData.session;
    const senhaDeAntes = cadastroRepetido(signUpData.user);
    // Já entrou: passa a valer a senha que a pessoa acabou de escolher.
    if (hasSession && senhaDeAntes) await supabase.auth.updateUser({ password }).catch(() => null);
    const perfil = hasSession && signUpData.user ? await carregarConta(signUpData.user).catch(() => null) : null;
    // Sem sessão, a conta espera a confirmação do e-mail: a tela mostra "Confira seu e-mail", e já
    // diz se depois disso um administrador ainda precisa liberar.
    const espera = vd?.aprovacao === true ? false : undefined;
    return { pending: true, isApproved: perfil ? !!perfil.is_approved : espera, confirmarEmail: !hasSession, senhaDeAntes };
  };

  const signOut = async () => {
    // Marcar offline é cortesia: se falhar ou demorar, a saída acontece do mesmo jeito.
    if (user) await comPrazo(supabase.from("profiles").update({ status: "offline" }).eq("id", user.id));
    guardarMotivoDaEntrada(profile && !profile.is_active ? "desativada" : null);
    await sair();
  };

  const refreshProfile = async () => {
    if (user) await carregarConta(user);
  };

  const value = useMemo<AuthContextValue>(() => ({
    user, session, profile, role, isLoading, profileSettled,
    isAdmin: role === "admin",
    isMember: role === "member",
    isApproved: !!profile?.is_approved,
    isActive: profile ? profile.is_active : true,
    isPendingApproval: !!profile && profile.is_active && !profile.is_approved,
    signIn, signUp, signOut, refreshProfile,
  }), [user, session, profile, role, isLoading, profileSettled]);

  return <AuthContext.Provider value={value}><Fragment key={trocas}>{children}</Fragment></AuthContext.Provider>;
}
