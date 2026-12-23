import { useEffect, useRef, useState } from "react";

import { useConvite } from "@/hooks/useConvite";
import { usePrimeiroAcesso } from "@/hooks/usePrimeiroAcesso";
import { conviteDoLink } from "@/lib/convite";
import { AVISO_DA_ENTRADA, motivoDaEntrada } from "@/lib/entrada";

import { LoginForm } from "./LoginForm";
import { PalcoConta } from "./PalcoConta";
import { SignupForm } from "./SignupForm";

type Tela = "entrar" | "criar";

const PECA_OUTRO = "Peça um novo para quem convidou você.";
/** O link que não vale mais: a tela diz por quê e segue funcionando sem ele. */
const AVISO_DO_CONVITE = {
  aceito: "Este convite já foi usado. Se foi por você, entre com o seu e-mail e a sua senha.",
  vencido: `Este convite venceu. ${PECA_OUTRO}`,
  cancelado: `Este convite foi cancelado. ${PECA_OUTRO}`,
  inexistente: `Este link de convite não está certo. ${PECA_OUTRO}`,
} as const;

interface Props {
  /** Liga enquanto a pessoa entra ou cria a conta (o /auth segura o redirecionamento). */
  aoSegurar?: (segurando: boolean) => void;
}

/**
 * Tela de /auth: o palco "Presença" com Entrar e Criar conta no mesmo cartão.
 *
 * Instância nova (nenhum cadastro ainda): abre direto em Criar conta, com o título "Crie a conta
 * de administrador", porque o primeiro cadastro é quem vira administrador da plataforma. Depois
 * disso, a tela é a de sempre: Entrar, com o Criar conta no rodapé.
 *
 * Com um link de convite da equipe, abre em Criar conta com o e-mail convidado no lugar.
 */
export function AuthLayout({ aoSegurar }: Props) {
  const { primeiroAcesso } = usePrimeiroAcesso();
  const [conviteId] = useState(conviteDoLink);
  const [motivo] = useState(motivoDaEntrada);
  const { data: convite } = useConvite(conviteId);
  const [tela, setTela] = useState<Tela>(() => (primeiroAcesso || conviteId ? "criar" : "entrar"));
  const escolheu = useRef(false);

  // Convite já usado: quase sempre é a própria pessoa voltando pelo link.
  const situacao = convite?.situacao;
  useEffect(() => {
    if (situacao && situacao !== "aberto" && !escolheu.current) setTela("entrar");
  }, [situacao]);
  const aviso = situacao && situacao !== "aberto" ? AVISO_DO_CONVITE[situacao] : undefined;
  const telaAtual = aviso && !primeiroAcesso ? "entrar" : tela;

  const trocar = (nova: Tela) => {
    escolheu.current = true;
    setTela(nova);
  };

  const testId = primeiroAcesso ? "auth-primeiro-acesso" : "auth-login";

  return (
    <PalcoConta tela={telaAtual}>
      <div data-testid={testId} data-tela={telaAtual}>
        {telaAtual === "entrar" ? (
          <LoginForm aviso={aviso ?? (motivo ? AVISO_DA_ENTRADA[motivo] : undefined)} aoCriarConta={primeiroAcesso || (conviteId && !aviso) ? () => trocar("criar") : undefined} aoSegurar={aoSegurar} />
        ) : (
          <SignupForm
            primeiroAcesso={primeiroAcesso}
            // Sem resposta do servidor, o id vai assim mesmo: quem confere é ele, no cadastro.
            conviteId={aviso ? null : conviteId}
            convite={convite?.situacao === "aberto" ? convite : undefined}
            aviso={aviso}
            aoEntrar={() => trocar("entrar")}
            aoSegurar={aoSegurar}
          />
        )}
      </div>
    </PalcoConta>
  );
}
