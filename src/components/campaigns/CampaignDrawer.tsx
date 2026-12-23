import { useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Aviso, BarraProgresso, Botao, Esqueleto } from "@/components/via";
import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import { useResultadoDaCampanha, type Campaign, type ResultadoDaCampanha } from "@/hooks/useCampaigns";
import { useTags } from "@/hooks/useTags";
import { textoDoErro } from "@/lib/erroNaTela";
import { quandoComHora } from "@/lib/format";
import { lerVariaveis, previaDoModelo } from "@/lib/variaveisDoModelo";
import { EstadoDaCampanha } from "./EstadoDaCampanha";
import { s } from "./estilos";

const numero = (n: number) => n.toLocaleString("pt-BR");
const porCento = (parte: number, todo: number) => (todo > 0 ? ` (${Math.round((100 * parte) / todo)}%)` : "");

/** Cada número com o nome embaixo. A entrega, a leitura e a resposta contam sobre o que saiu. */
function Numeros({ r }: { r: ResultadoDaCampanha }) {
  const itens: [string, string][] = [
    ["Enviadas", numero(r.enviadas)],
    [`Entregues${porCento(r.entregues, r.enviadas)}`, numero(r.entregues)],
    [`Lidas${porCento(r.lidas, r.enviadas)}`, numero(r.lidas)],
    [`Responderam${porCento(r.responderam, r.enviadas)}`, numero(r.responderam)],
    ["Não saíram", numero(r.falharam)],
    ["Na fila", numero(r.na_fila)],
  ];
  return (
    <dl className={s.numeros} data-testid="campanha-numeros">
      {itens.map(([nome, valor]) => (
        <div key={nome} className={s.numero}>
          <dt>{nome}</dt>
          <dd className={s.numeroValor}>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function Resultado({ campanha }: { campanha: Campaign }) {
  const { data: r, error, refetch } = useResultadoDaCampanha(campanha);
  if (!r) {
    return error ? (
      <Aviso tom="erro" compacto acao={<Botao variante="contorno" tamanho="compacto" onClick={() => refetch()}>Tentar de novo</Botao>}>
        {textoDoErro(error, "Não foi possível carregar o resultado.")}
      </Aviso>
    ) : (
      <Esqueleto forma="bloco" altura={120} rotulo="Carregando o resultado" />
    );
  }
  const feitas = r.total - r.na_fila;
  const noMeio = campanha.status === "sending" || campanha.status === "paused";
  return (
    <>
      {noMeio && (
        <div className={s.andamento}>
          <BarraProgresso valor={(100 * feitas) / Math.max(r.total, 1)} rotulo="Andamento do envio" textoValor={`${numero(feitas)} de ${numero(r.total)}`} />
          <p className={s.texto}>{numero(feitas)} de {numero(r.total)}</p>
        </div>
      )}
      <Numeros r={r} />
      {r.enviadas > 0 && r.entregues === 0 && <p className={s.texto}>O canal ainda não avisou quem recebeu.</p>}
      {r.motivos.length > 0 && (
        <section className={s.andamento} aria-labelledby="campanha-motivos-titulo">
          <h3 id="campanha-motivos-titulo" className={s.subtitulo}>Por que não saíram</h3>
          <ul className={s.motivos} data-testid="campanha-motivos">
            {r.motivos.map((m) => (
              <li key={m.motivo}>{m.motivo} {m.quantos > 1 && `(${numero(m.quantos)} contatos)`}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** A campanha aberta: em que pé está, o que aconteceu com quem está na lista e a mensagem que saiu. */
export function CampaignDrawer({ campanha, por, acao, aoFechar }: {
  /** null: fechada. */
  campanha: Campaign | null;
  /** Por onde ela sai: o nome do número ou da conta. */
  por: (campanha: Campaign) => string;
  /** O que dá para fazer agora: disparar, pausar ou continuar. */
  acao: (campanha: Campaign) => ReactNode;
  aoFechar: () => void;
}) {
  const { data: tags } = useTags();
  // Enquanto a gaveta fecha, ela segue mostrando a mesma campanha.
  const [ultima, setUltima] = useState(campanha);
  if (campanha && campanha !== ultima) setUltima(campanha);
  const c = campanha ?? ultima;

  const dados: [string, string][] = c ? [
    ["Público", c.source_tag_id ? `Tag: ${tags?.find((t) => t.id === c.source_tag_id)?.name ?? "excluída"}` : "Todos que o canal alcança"],
    ["Destinatários", numero(c.total_recipients)],
    ...(c.template_name ? [["Modelo", `${c.template_name} (${c.template_language})`] as [string, string]] : []),
    ["Criada", quandoComHora(c.created_at)],
    ...(c.scheduled_at ? [["Agendada para", quandoComHora(c.scheduled_at)] as [string, string]] : []),
    ...(c.started_at ? [["Começou", quandoComHora(c.started_at)] as [string, string]] : []),
    ...(c.completed_at ? [["Terminou", quandoComHora(c.completed_at)] as [string, string]] : []),
  ] : [];

  return (
    <Sheet open={!!campanha} onOpenChange={(aberta) => !aberta && aoFechar()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg" data-testid="campanha-gaveta">
        {c && (
          // A gaveta abre fora da página: marca a identidade aqui para a fonte e a tinta valerem.
          <div data-identidade="via">
            <SheetHeader className="space-y-1 pr-8 text-left">
              <SheetTitle className="text-xl font-semibold" style={{ color: "var(--via-tinta)" }}>{c.name}</SheetTitle>
              <SheetDescription style={{ color: "var(--via-tinta-3)" }}>{channelMeta(c.channel).label} · {por(c)}</SheetDescription>
            </SheetHeader>
            <div className={s.gaveta}>
              <div className={s.situacao}>
                <EstadoDaCampanha status={c.status} />
                {acao(c)}
              </div>
              {c.status === "paused" && (
                <Aviso tom="atencao" compacto titulo={c.motivo_da_pausa ? (c.started_at ? "Ela parou de enviar" : "Ela ainda não saiu") : undefined}>
                  {c.motivo_da_pausa ?? "Você pausou o envio."} Quem falta recebe quando você continuar.
                </Aviso>
              )}
              {c.started_at && <Resultado campanha={c} />}
              <div className={s.bloco}>
                <p className={`m-0 ${s.blocoApoio}`}>Mensagem</p>
                <p className={s.previa}>{c.template_name ? previaDoModelo(c.message_template, lerVariaveis(c.variables) ?? []) : c.message_template}</p>
              </div>
              <dl className={s.revisao}>
                {dados.map(([rotulo, valor]) => (
                  <div key={rotulo} className={s.revisaoLinha}>
                    <dt>{rotulo}</dt>
                    <dd>{valor}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
