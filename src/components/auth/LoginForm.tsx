import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Aviso, Botao, Campo, CampoSenha } from "@/components/via";

import { CartaoConta, classesConta as s, ICONE_DO_CAMPO } from "./CartaoConta";
import { ConfiraEmail } from "./ConfiraEmail";
import { esperaRestante, reenviarConfirmacao, type Reenvio } from "./confirmacao";
import { traduzirErroConta, type ErroConta } from "./erros";
import { voltaDoEmail } from "@/lib/previa";
import { ESPERA_NO_CENTRO_MS, palcoParado, TEMPO_GIRO_MS, usePalcoConta } from "./PalcoConta";
import { ERRO_EMAIL_FORMATO, esquemaEmailLogin, esquemaEntrar, primeiroProblema } from "./validacao";

function focar(id: string) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (el && !(el as HTMLInputElement).disabled) el.focus({ preventScroll: true });
  }, 60);
}

interface Props {
  /** Por que o convite não vale mais, ou por que a pessoa veio parar aqui. */
  aviso?: string;
  /** "Ainda não tem conta? Criar conta": troca a tela dentro do mesmo palco. */
  aoCriarConta?: () => void;
  /** Liga enquanto a pessoa entra: o /auth não redireciona sozinho no meio da passagem. */
  aoSegurar?: (segurando: boolean) => void;
}

/**
 * Entrar, no cartão do palco "Presença". A lógica é a de sempre (`signIn` → `isApproved === false`
 * vai para /pending-approval; senão, "/", que abre a tela inicial do modelo). O e-mail ainda não
 * confirmado (`emailNaoConfirmado`) não é erro: o link sai de novo e entra "Confira seu e-mail". Depois de entrar, o
 * cartão fecha no olho e o quadrado se contrai no `carregando` do próprio palco, sem voo; 660 ms
 * depois a rota troca.
 */
export function LoginForm({ aviso, aoCriarConta, aoSegurar }: Props) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const palco = usePalcoConta();

  // O e-mail digitado no Criar conta vem junto (a senha nunca).
  const [email, setEmail] = useState(() => palco.email);
  const [password, setPassword] = useState("");
  const [emailTocado, setEmailTocado] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState<ErroConta | null>(null);
  const [erroCampo, setErroCampo] = useState<{ campo: "email" | "senha"; mensagem: string } | null>(null);
  const [enviandoLink, setEnviandoLink] = useState(false);
  const [avisoLink, setAvisoLink] = useState<{ tom: "sucesso" | "erro"; texto: ReactNode; anuncio?: string } | null>(
    null,
  );
  /** O e-mail ainda não foi confirmado: o cartão "Confira seu e-mail" no lugar do formulário. */
  const [confira, setConfira] = useState<{ email: string; envio: Reenvio } | null>(null);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const emailOk = esquemaEmailLogin.safeParse(email).success;
  const erroFormatoEmail = email.trim().length > 0 && !emailOk && (emailTocado || password.length > 0);
  const bloqueada = !(emailOk && password.length > 0) || entrando;

  const irPara = (destino: string) => navigate(destino, { replace: true });

  const onForgotPassword = async () => {
    // Enquanto envia, o botão fica `aria-disabled` (não `disabled`): o foco continua nele.
    if (enviandoLink || entrando) return;
    setAvisoLink(null);
    const parsed = esquemaEmailLogin.safeParse(email);
    if (!parsed.success) {
      setErroCampo({ campo: "email", mensagem: "Escreva o seu e-mail aqui para receber o link de senha nova." });
      focar("login-email");
      return;
    }
    setEnviandoLink(true);
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: voltaDoEmail("/auth/reset-password"),
    });
    if (!montado.current) return;
    setEnviandoLink(false);
    if (error) {
      setAvisoLink({ tom: "erro", texto: "Não deu para enviar o link agora. Confira o e-mail e tente de novo em instantes." });
      return;
    }
    setAvisoLink({
      tom: "sucesso",
      texto: (
        <>
          Enviamos um link para <b>{parsed.data}</b>. Abra o link para criar uma senha nova. Se não chegar em alguns
          minutos, olhe a caixa de spam.
        </>
      ),
      // O aviso entra na tela já com o texto: quem anuncia é a região do cartão, já montada.
      anuncio: `Enviamos um link para ${parsed.data}. Abra o link para criar uma senha nova. Se não chegar em alguns minutos, olhe a caixa de spam.`,
    });
  };

  /** A passagem do palco até o carregando no centro; sem ela (movimento reduzido, sem WAAPI), vai na hora. */
  const passarEIr = async () => {
    const ok = await palco.passagem({ voo: false });
    // Com a passagem feita, a sessão já existe: ir não depende desta tela continuar montada.
    if (ok) {
      setTimeout(() => irPara("/"), ESPERA_NO_CENTRO_MS);
      return;
    }
    if (montado.current) irPara("/");
  };

  const onSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (bloqueada) return;
    setAvisoLink(null);
    const parsed = esquemaEntrar.safeParse({ email, password });
    if (!parsed.success) {
      const p = primeiroProblema(parsed.error);
      const campo = p.campo === "senha" ? "senha" : "email";
      setErroCampo({ campo, mensagem: p.mensagem });
      focar(campo === "senha" ? "login-password" : "login-email");
      return;
    }
    // Enviar durante a entrada não espera a coreografia: a tela assenta na hora.
    palco.assentar();
    const inicio = Date.now();
    setEntrando(true);
    setErro(null);
    setErroCampo(null);
    aoSegurar?.(true);

    let resposta: Awaited<ReturnType<typeof signIn>>;
    try {
      resposta = await signIn(parsed.data.email, password);
    } catch (falha) {
      resposta = { error: falha instanceof Error && falha.message ? falha.message : "falha" };
    }
    if (!montado.current) return;

    if (resposta.emailNaoConfirmado) {
      // Não é erro de quem digitou: o link sai de novo (se não saiu um há pouco, nesta aba) e o
      // cartão "Confira seu e-mail" entra no lugar do formulário.
      const alvo = parsed.data.email;
      const espera = esperaRestante(alvo);
      const envio: Reenvio = espera > 0 ? { ok: false, segundos: espera } : await reenviarConfirmacao(alvo);
      if (!montado.current) return;
      setEntrando(false);
      aoSegurar?.(false);
      setConfira({ email: alvo, envio });
      return;
    }

    if (resposta.error) {
      const problema = traduzirErroConta(resposta.error, "entrar");
      setEntrando(false);
      setErro(problema);
      aoSegurar?.(false);
      // A senha errada: o quadrado treme (não faz nada com movimento reduzido).
      if (problema.campo === "senha") palco.tremer();
      if (problema.campo) focar(problema.campo === "email" ? "login-email" : "login-password");
      return;
    }
    if (resposta.isApproved === false) {
      // Sem passagem: a tela de espera mostra a mensagem no mesmo palco.
      irPara("/pending-approval");
      return;
    }
    if (palcoParado()) {
      irPara("/");
      return;
    }
    // O botão gira pelo menos 380 ms antes de o cartão fechar.
    setTimeout(
      () => (montado.current ? void passarEIr() : irPara("/")),
      Math.max(0, TEMPO_GIRO_MS - (Date.now() - inicio)),
    );
  };

  const erroEmail = erroFormatoEmail
    ? ERRO_EMAIL_FORMATO
    : erroCampo?.campo === "email"
      ? erroCampo.mensagem
      : erro?.campo === "email"
        ? erro.mensagem
        : undefined;
  const erroSenha =
    erroCampo?.campo === "senha" ? erroCampo.mensagem : erro?.campo === "senha" ? erro.mensagem : undefined;
  const erroGeral = erro && !erro.campo ? erro : null;

  if (confira) {
    return (
      <ConfiraEmail
        email={confira.email}
        senha={password}
        origem="entrar"
        envio={confira.envio}
        aoVoltar={() => {
          // De volta ao formulário, com o e-mail e a senha que já estavam: depois do link, é só entrar.
          setConfira(null);
          focar("login-password");
        }}
      />
    );
  }

  return (
    <CartaoConta
      idTitulo="entrar-titulo"
      sobretitulo="Entrar"
      titulo="Entre na sua conta"
      subtitulo="Use seu usuário ou e-mail e sua senha."
      anuncio={entrando ? "Entrando…" : enviandoLink ? "Enviando o link…" : (avisoLink?.anuncio ?? "")}
      className="auth-form-box login"
      troca={aoCriarConta ? { ativa: "entrar", aoTrocar: aoCriarConta, travada: entrando } : undefined}
    >
      <form className={s.form} onSubmit={onSubmit} noValidate>
        {aviso ? <Aviso tom="atencao" compacto>{aviso}</Aviso> : null}
        <Campo
          id="login-email"
          data-testid="auth-email"
          rotulo="Usuário ou e-mail"
          prefixo={ICONE_DO_CAMPO.email}
          type="text"
          autoComplete="username"
          value={email}
          onChange={(ev) => {
            setEmail(ev.target.value);
            palco.definirEmail(ev.target.value);
            if (erro) setErro(null);
            if (erroCampo?.campo === "email") setErroCampo(null);
          }}
          onBlur={() => setEmailTocado(true)}
          placeholder="admin ou seu e-mail"
          erro={erroEmail}
        />
        {/* "Esqueceu a senha?" fica na linha do rótulo, mas depois do campo no DOM: quem dá Tab
            do e-mail cai direto na senha. */}
        <div className={s.comAtalho} data-bloco="1">
          <CampoSenha
            id="login-password"
            data-testid="auth-senha"
            rotulo="Senha"
            prefixo={ICONE_DO_CAMPO.senha}
            autoComplete="current-password"
            value={password}
            onChange={(ev) => {
              setPassword(ev.target.value);
              if (erro) setErro(null);
              if (erroCampo?.campo === "senha") setErroCampo(null);
            }}
            placeholder="Sua senha"
            erro={erroSenha}
          />
          <button
            type="button"
            className={s.esqueci}
            onClick={() => void onForgotPassword()}
            disabled={entrando}
            aria-disabled={enviandoLink || undefined}
            data-testid="auth-esqueci"
          >
            {enviandoLink ? "Enviando o link" : "Esqueceu a senha?"}
          </button>
        </div>
        {avisoLink ? (
          <Aviso tom={avisoLink.tom} compacto>
            {avisoLink.texto}
          </Aviso>
        ) : null}
        {erroGeral ? (
          <Aviso tom="erro" compacto>
            {erroGeral.mensagem}
          </Aviso>
        ) : null}
        <Botao
          type="submit"
          tamanho="grande"
          largo
          disabled={bloqueada && !entrando}
          carregando={entrando}
          data-bloco="2"
          data-testid="auth-entrar"
        >
          {entrando ? "Entrando" : "Entrar"}
        </Botao>
      </form>
    </CartaoConta>
  );
}
