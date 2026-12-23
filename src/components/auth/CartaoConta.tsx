import type { ReactNode, Ref } from "react";
import { Check, Lock, Mail, UserRound } from "lucide-react";

import { Marca } from "@/components/Marca";
import { type Classes } from "@/components/via/cx";
import { CANAL } from "@/lib/marca";

import { conferirSenha } from "./validacao";
import estilos from "./CartaoConta.module.css";

export const classesConta = estilos as Classes<
  | "tela"
  | "sr"
  | "marca"
  | "logo"
  | "cab"
  | "sobretitulo"
  | "titulo"
  | "sub"
  | "form"
  | "formLista"
  | "regras"
  | "regrasTitulo"
  | "regrasLista"
  | "regra"
  | "regraIcone"
  | "comAtalho"
  | "esqueci"
  | "rodape"
  | "link"
  | "acoes"
  | "abas"
  | "aba"
>;

const s = classesConta;

/** As telas de conta do Subido têm uma linha acima do título, as abas Entrar / Criar conta e o
 *  ícone dentro do campo. As da Viver de IA têm a frase da troca no pé do cartão. */
const COM_ABAS = CANAL === "subido";

/** O ícone de cada campo de conta (o `prefixo` do `Campo`): vazio onde o desenho não tem. */
export const ICONE_DO_CAMPO: Partial<Record<"nome" | "email" | "senha", ReactNode>> = COM_ABAS
  ? {
      nome: <UserRound size={18} strokeWidth={2} />,
      email: <Mail size={18} strokeWidth={2} />,
      senha: <Lock size={18} strokeWidth={2} />,
    }
  : {};

/** A ida e volta entre Entrar e Criar conta, no mesmo palco. */
export interface TrocaDeTela {
  ativa: "entrar" | "criar";
  aoTrocar?: () => void;
  /** Enquanto entra ou cria a conta: sair daqui no meio deixaria a sessão aberta numa tela do login. */
  travada: boolean;
}

interface PropsCartao {
  idTitulo: string;
  /** A linha curta acima do título ("Entrar", "Primeiro acesso"). Só aparece no Subido. */
  sobretitulo: string;
  titulo: ReactNode;
  subtitulo: ReactNode;
  /** Texto da região de anúncio (leitor de tela). */
  anuncio?: string;
  refTitulo?: Ref<HTMLHeadingElement>;
  /** Só no Entrar e no Criar conta. */
  troca?: TrocaDeTela;
  /** Marcadores da tela (test id, classes que os e2e procuram). */
  testId?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * O conteúdo do cartão de conta. O cartão em si (o fundo branco, a sombra, o quadrado gigante
 * atrás) é do `PalcoConta`: aqui só a tela, em coluna. O cabeçalho é o bloco 0 da entrada; os
 * campos (o `Campo` já marca com `data-campo`) e o botão (`data-bloco="2"`) vêm nos `children`; o
 * rodapé é o bloco 3.
 */
export function CartaoConta({
  idTitulo,
  sobretitulo,
  titulo,
  subtitulo,
  anuncio = "",
  refTitulo,
  troca,
  testId,
  className,
  children,
}: PropsCartao) {
  return (
    <section className={[s.tela, className].filter(Boolean).join(" ")} aria-labelledby={idTitulo} data-testid={testId}>
      <p className={s.sr} role="status" aria-live="polite">
        {anuncio}
      </p>
      <div className={s.cab} data-bloco="0">
        <div className={s.marca}>
          <Marca className={s.logo} produto="Flow CRM" testId="auth-marca" />
        </div>
        {COM_ABAS ? <p className={s.sobretitulo}>{sobretitulo}</p> : null}
        <h1 id={idTitulo} ref={refTitulo} tabIndex={-1} className={s.titulo}>
          {titulo}
          {/* O ponto é só desenho: o nome do título continua sem ele. */}
          {COM_ABAS ? <span aria-hidden="true">.</span> : null}
        </h1>
        <p className={s.sub}>{subtitulo}</p>
      </div>
      {troca && COM_ABAS ? <AbasDaConta {...troca} /> : null}
      {children}
      {troca && !COM_ABAS ? <TrocaNoPe {...troca} /> : null}
    </section>
  );
}

/** "Ainda não tem conta? Criar conta" e "Já tem conta? Entrar", no pé do cartão. */
function TrocaNoPe({ ativa, aoTrocar, travada }: TrocaDeTela) {
  const entrando = ativa === "entrar";
  return (
    <p className={s.rodape} data-bloco="3" {...(travada ? { inert: "" } : {})}>
      {entrando ? "Ainda não tem conta?" : "Já tem conta?"}{" "}
      <button
        type="button"
        className={s.link}
        onClick={aoTrocar}
        data-testid={entrando ? "auth-trocar-criar" : "auth-trocar-entrar"}
      >
        {entrando ? "Criar conta" : "Entrar"}
      </button>
    </p>
  );
}

/** As mesmas duas telas em abas, entre o texto e o formulário. */
function AbasDaConta({ ativa, aoTrocar, travada }: TrocaDeTela) {
  return (
    <div
      className={s.abas}
      role="tablist"
      aria-label="Entrar ou criar conta"
      data-ativa={ativa}
      {...(travada ? { inert: "" } : {})}
    >
      {(["entrar", "criar"] as const).map((qual) => (
        <button
          key={qual}
          type="button"
          role="tab"
          className={s.aba}
          aria-selected={qual === ativa}
          onClick={qual === ativa ? undefined : aoTrocar}
          data-testid={qual === ativa ? undefined : `auth-trocar-${qual}`}
        >
          {qual === "entrar" ? "Entrar" : "Criar conta"}
        </button>
      ))}
    </div>
  );
}

/**
 * A lista da senha nova (Criar conta e Redefinir senha), sob o campo: aparece antes de digitar e
 * marca cada item a cada tecla. Sem `aria-live`, que falaria a cada tecla: a lista descreve o
 * campo (`aria-describedby`), e cada item diz no texto escondido se está feito ou falta.
 */
export function RegrasDaSenha({ senha, id }: { senha: string; id: string }) {
  const { itens } = conferirSenha(senha);
  const idTitulo = `${id}-titulo`;
  // O `id` é do bloco inteiro (o título e a lista): é ele que descreve o campo, e o leitor de
  // tela ouve "A senha precisa ter" antes dos itens.
  return (
    <div id={id} className={s.regras} data-testid="auth-regras-descricao">
      <p id={idTitulo} className={s.regrasTitulo}>
        A senha precisa ter
      </p>
      <ul className={s.regrasLista} aria-labelledby={idTitulo} data-testid="auth-regras">
        {itens.map((item) => (
          <li key={item.id} className={s.regra} data-regra={item.id} data-ok={item.ok || undefined}>
            <span className={s.regraIcone} aria-hidden="true">
              <Check size={10} strokeWidth={3.5} />
            </span>
            <span>{item.texto}</span>
            {/* Com o ponto, a descrição lida no campo não emenda um item no outro. */}
            <span className={s.sr}>{item.ok ? ", feito." : ", falta."}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
