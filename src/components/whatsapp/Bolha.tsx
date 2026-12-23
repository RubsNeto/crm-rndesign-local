import { Fragment, memo, useEffect, useState, type ReactNode } from "react";
import {
  Bot, CalendarClock, Check, CheckCheck, CircleAlert, Clock, Flag, Megaphone, RadioTower, Smartphone, StickyNote, Zap,
} from "lucide-react";
import type { Classes } from "@/components/via";
import { AudioMessage } from "@/components/whatsapp/AudioMessage";
import { MediaMessage } from "@/components/whatsapp/MediaMessage";
import { alvoDaMensagem } from "@/lib/assistente/roteiro";
import { formatDateTime, quandoComHora } from "@/lib/format";
import { SAINDO, type MensagemNaTela } from "@/lib/mensagensDaConversa";
import { lerAnuncio } from "@/lib/origem";
import estilos from "./Conversas.module.css";

const s = estilos as Classes<"link">;

type Mensagem = MensagemNaTela;
type Icone = typeof Bot;

interface Props {
  mensagem: Mensagem;
  /** Ausente quando a pessoa não pode reportar (não é administrador nem gestor). */
  aoReportar?: (mensagemId: string) => void;
  /** Ausente quando não adianta mandar de novo (encerrada, ou só sai com modelo aprovado). */
  aoTentarDeNovo?: (mensagem: Mensagem) => void;
  aoApagar?: (mensagemId: string) => void;
}

/**
 * Uma mensagem no histórico: a bolha da conversa ou o registro do que não é troca de mensagens.
 * O `memo` é pelo campo de escrever: sem ele, cada letra digitada redesenharia a conversa toda.
 */
export const Bolha = memo(function Bolha({ mensagem, aoReportar, aoTentarDeNovo, aoApagar }: Props) {
  const falhou = mensagem.status === "failed" && mensagem.direction === "outbound";
  const falha = falhou && <NaoEnviada mensagem={mensagem} aoTentarDeNovo={aoTentarDeNovo} aoApagar={aoApagar} />;

  if (mensagem.is_internal_note) {
    return (
      <Registro icone={StickyNote} titulo="Nota interna" falha={falha} apagado={mensagem.status === SAINDO}>
        {mensagem.content}
      </Registro>
    );
  }
  // A que saiu de um agendamento não é algo digitado agora: sem o registro, o histórico não conta isso.
  if (mensagem.scheduled_message_id) {
    const automatica = mensagem.origem === "automacao";
    return (
      <Registro
        icone={automatica ? Zap : CalendarClock}
        titulo={`${automatica ? "Mensagem automática" : "Mensagem agendada"} · ${formatDateTime(mensagem.sent_at)}`}
        falha={falha}
        testId="msg-agendada-enviada"
      >
        {mensagem.content}
      </Registro>
    );
  }
  return <Fala mensagem={mensagem} falha={falha} aoReportar={aoReportar} />;
});

/** No meio do histórico, sem lado: a nota da equipe e o que a plataforma fez sozinha. */
function Registro({ icone: Icone, titulo, falha, apagado = false, testId, children }: {
  icone: Icone;
  titulo: string;
  falha?: ReactNode;
  apagado?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center">
      <div
        className="max-w-[80%] rounded-lg px-3 py-2 text-sm"
        style={{ background: "var(--via-surface)", color: "var(--via-text-body)", opacity: apagado ? 0.6 : undefined }}
        data-testid={testId}
      >
        <p className="mb-0.5 flex flex-wrap items-center gap-1 text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>
          <Icone className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          {titulo}
        </p>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{children}</p>
      </div>
      {falha}
    </div>
  );
}

/** De onde veio o que não foi escrito na tela do CRM. */
const ORIGENS: Record<string, { rotulo: string; Icone: Icone }> = {
  celular: { rotulo: "Pelo celular", Icone: Smartphone },
  fora: { rotulo: "Por fora do CRM", Icone: RadioTower },
  campanha: { rotulo: "Campanha", Icone: Megaphone },
  lembrete: { rotulo: "Lembrete", Icone: CalendarClock },
  automacao: { rotulo: "Mensagem automática", Icone: Zap },
};

function Fala({ mensagem, falha, aoReportar }: { mensagem: Mensagem; falha: ReactNode; aoReportar?: (id: string) => void }) {
  const nossa = mensagem.direction === "outbound";
  const audio = mensagem.type === "audio";
  const midia = mensagem.type === "image" || mensagem.type === "video" || mensagem.type === "document" ? mensagem.type : null;
  const origem = mensagem.is_from_ai ? { rotulo: "IA", Icone: Bot } : ORIGENS[mensagem.origem ?? ""];
  const suave = { color: nossa ? "rgba(255,255,255,0.75)" : "var(--via-text-muted)" };
  const anuncio = nossa ? null : lerAnuncio(mensagem.anuncio);

  return (
    <div className={`flex flex-col ${nossa ? "items-end" : "items-start"}`}>
      <div className={`group flex w-full items-center gap-1.5 ${nossa ? "justify-end" : "justify-start"}`}>
        {/* Aparece ao passar o mouse, antes da bolha para não empurrar o texto. */}
        {mensagem.is_from_ai && aoReportar && (
          <button
            type="button"
            data-testid="report-ai-message"
            onClick={() => aoReportar(mensagem.id)}
            title="Reportar esta resposta"
            aria-label="Reportar esta resposta da IA"
            className="shrink-0 rounded-md p-1 opacity-0 transition-opacity hover:bg-[var(--via-ciano-nevoa)] focus:opacity-100 focus-visible:outline-none focus-visible:[box-shadow:var(--via-anel)] group-hover:opacity-100"
            style={{ color: "var(--via-text-muted)" }}
          >
            <Flag className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        )}
        <div
          className="max-w-[75%] space-y-1 rounded-[20px] px-4 py-3"
          // A bolha é um alvo do cursor da assistente (a resposta errada marcada com "Foi isto?").
          data-assistente-alvo={alvoDaMensagem(mensagem.id)}
          style={nossa
            ? { background: "var(--via-navy)", color: "var(--via-white)" }
            : { background: "var(--via-ciano-nevoa)", color: "var(--via-text-primary)" }}
        >
          {origem && (
            <p className="flex items-center gap-1 text-xs font-medium" style={suave}>
              <origem.Icone className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              {origem.rotulo}
            </p>
          )}
          {anuncio && <VeioDoAnuncio {...anuncio} />}
          {midia && (mensagem.media_url
            ? <MediaMessage path={mensagem.media_url} tipo={midia} escuro={nossa} />
            : <SemArquivo mensagem={mensagem} falta="O arquivo não pôde ser baixado" cor={suave} />)}
          {audio && (mensagem.media_url
            ? <AudioMessage path={mensagem.media_url} escuro={nossa} />
            : <SemArquivo mensagem={mensagem} falta="Áudio indisponível" cor={suave} />)}
          {/* Em áudio, o texto é a transcrição (recebido) ou o que a IA falou (enviado). */}
          {audio && (mensagem.content
            ? <p className="text-[10px] font-medium uppercase tracking-wide" style={suave}>Transcrição</p>
            : <p className="text-xs italic" style={suave}>Sem transcrição</p>)}
          {mensagem.content && (
            <p
              className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${audio ? "text-[0.8125rem] opacity-80" : "text-sm"}`}
            >
              <ComLinks texto={mensagem.content} />
            </p>
          )}
          <p className="flex items-center justify-end gap-1 text-[10px]" style={suave}>
            {quandoComHora(mensagem.sent_at)}
            {nossa && <Situacao status={mensagem.status} semInternet={!!mensagem.soAqui?.semInternet} />}
          </p>
        </div>
      </div>
      {falha}
    </div>
  );
}

/** O que trouxe a pessoa: sem isto, "Quero saber mais" não diz de quê. */
function VeioDoAnuncio({ tipo, titulo, texto, link }: NonNullable<ReturnType<typeof lerAnuncio>>) {
  return (
    <div className="my-1 space-y-0.5 rounded-lg px-2.5 py-2" style={{ background: "var(--via-canvas)" }} data-testid="veio-do-anuncio">
      <p className="flex items-center gap-1 text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>
        <Megaphone className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
        {tipo === "publicacao" ? "Veio da publicação" : "Veio do anúncio"}
      </p>
      {titulo && <p className="text-sm font-medium [overflow-wrap:anywhere]">{titulo}</p>}
      {texto && <p className="line-clamp-2 text-xs [overflow-wrap:anywhere]" style={{ color: "var(--via-text-body)" }} title={texto}>{texto}</p>}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="inline-block text-xs underline underline-offset-2">
          {tipo === "publicacao" ? "Ver publicação" : "Ver anúncio"}
        </a>
      )}
    </div>
  );
}

/** Um traço, saiu; dois, chegou; dois em ciano, a pessoa leu. Como no WhatsApp. */
function Situacao({ status, semInternet }: { status: string; semInternet: boolean }) {
  if (status === "failed") return null;
  const [texto, Icone] =
    status === SAINDO ? [semInternet ? "Sem internet. Sai assim que a conexão voltar" : "Enviando", Clock] as const
    : status === "read" ? ["Lida", CheckCheck] as const
    : status === "delivered" ? ["Entregue", CheckCheck] as const
    : ["Enviada", Check] as const;
  return (
    <>
      {status === SAINDO && semInternet && <span>Sem internet</span>}
      <span title={texto} data-testid="situacao-da-mensagem">
        <Icone
          className="h-3 w-3"
          strokeWidth={status === "read" ? 2.25 : 1.75}
          style={status === "read" ? { color: "var(--via-ciano)" } : undefined}
          aria-hidden="true"
        />
        <span className="sr-only">{texto}</span>
      </span>
    </>
  );
}

function NaoEnviada({ mensagem, aoTentarDeNovo, aoApagar }: Pick<Props, "mensagem" | "aoTentarDeNovo" | "aoApagar">) {
  const daTela = !!mensagem.soAqui;
  // Só o texto que a equipe, a IA ou o agendamento mandou: campanha e lembrete têm o envio deles.
  const refaz = daTela || (mensagem.type === "text" && (!mensagem.origem || mensagem.origem === "automacao"));
  return (
    <div className="mt-1 flex max-w-[80%] flex-wrap items-center gap-x-3 gap-y-0.5 text-xs" data-testid="mensagem-nao-enviada">
      <span className="inline-flex min-w-0 items-start gap-1" style={{ color: "var(--via-erro)" }} role={daTela ? "alert" : undefined}>
        <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{mensagem.erro_do_envio ? `Não enviada. ${mensagem.erro_do_envio}` : "Não enviada"}</span>
      </span>
      {refaz && aoTentarDeNovo && (
        <button type="button" className={s.link} onClick={() => aoTentarDeNovo(mensagem)}>Tentar de novo</button>
      )}
      {daTela && aoApagar && (
        <button type="button" className={s.link} onClick={() => aoApagar(mensagem.id)}>Apagar</button>
      )}
    </div>
  );
}

/** O servidor baixa o arquivo logo depois de gravar a mensagem. Passado isto, ele não vem mais. */
const ESPERA_DO_ARQUIVO_MS = 2 * 60_000;

function SemArquivo({ mensagem, falta, cor }: { mensagem: Mensagem; falta: string; cor: { color: string } }) {
  // Na demonstração não há servidor baixando nada: o exemplo é assim mesmo.
  const resta = mensagem.is_demo ? 0 : new Date(mensagem.created_at).getTime() + ESPERA_DO_ARQUIVO_MS - Date.now();
  const [vindo, setVindo] = useState(resta > 0);
  useEffect(() => {
    if (!vindo) return;
    const relogio = window.setTimeout(() => setVindo(false), Math.max(0, resta));
    return () => window.clearTimeout(relogio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vindo]);
  return <p className="text-xs" style={cor}>{vindo ? "Carregando arquivo…" : falta}</p>;
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]}'])/i;

/** O endereço que a pessoa mandou (o mapa da localização, a página do produto) abre com um clique. */
function ComLinks({ texto }: { texto: string }) {
  // Com um grupo na expressão, o split devolve também o que casou, nas posições ímpares.
  return texto.split(LINK).map((parte, i) =>
    i % 2 ? (
      <a key={i} href={parte} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
        {parte}
      </a>
    ) : (
      <Fragment key={i}>{parte}</Fragment>
    ));
}
