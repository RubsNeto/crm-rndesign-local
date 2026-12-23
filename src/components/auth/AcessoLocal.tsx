import { useState, type FormEvent } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Campo, CampoSenha } from "@/components/via";
import { RnCommerceButton } from "@/rn/src/react/RnCommerce";
import simbolo from "@/rn/assets/brand/rn-icon.png";
import s from "./AcessoLocal.module.css";

export function AcessoLocal() {
  const { signIn } = useAuth();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    setErro("");
    setEnviando(true);
    try {
      if (usuario.trim().toLowerCase() !== "admin") {
        setErro("Confira o usuário e a senha.");
        return;
      }
      const resposta = await signIn("admin@example.com", senha);
      if (resposta.error) setErro("Confira o usuário e a senha.");
    } catch {
      setErro("Confira se o banco local está em execução.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className={s.acesso}>
      <div className={s.palco} aria-hidden="true">
        <div className={s.luz} />
        <div className={s.selo}>
          <img src={simbolo} alt="" />
          <div className={s.cristal} />
        </div>
        <div className={s.assinatura}>RN Design</div>
      </div>
      <section className={s.coluna}>
        <form onSubmit={entrar} className={s.formulario}>
          <div className={s.marca}><img src={simbolo} alt="" />Flow CRM</div>
          <h1>Boas-vindas<span>.</span></h1>
          <p>Entre para acessar seu espaço de trabalho.</p>
          <Campo id="login-email" rotulo="Usuário" autoComplete="username" required
            value={usuario} onChange={(e) => setUsuario(e.target.value)}
            placeholder="Seu usuário" data-testid="auth-email" />
          <CampoSenha id="login-password" rotulo="Senha" autoComplete="current-password" required
            value={senha} onChange={(e) => setSenha(e.target.value)}
            placeholder="Sua senha" data-testid="auth-senha" />
          {erro && <div role="alert">{erro}</div>}
          <RnCommerceButton type="submit" loading={enviando} trailingIcon={<ArrowRight size={19} />} data-testid="auth-entrar">
            Entrar
          </RnCommerceButton>
          <small><LockKeyhole size={14} /> Ambiente local</small>
        </form>
      </section>
    </main>
  );
}
