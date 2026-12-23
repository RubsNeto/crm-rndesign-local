import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  CalendarClock, CalendarDays, CalendarX2, Check, ChevronLeft, ChevronRight, CircleCheck, Plus, Settings2, Trash2, UserX, Video,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Botao, BotaoIcone, BotaoLink, CLASSE_DE_DESTAQUE, CabecalhoDaTela, Esqueleto, Estado, EstadoVazio, Pagina,
  cx, rolarAteDestaque, type TomEstado,
} from "@/components/via";
import { MenuDaLinha } from "@/components/listas/MenuDaLinha";
import { Confirmar } from "@/components/settings/Confirmar";
import { ErrorState } from "@/components/ErrorState";
import { useAuth } from "@/hooks/useAuth";
import { useEscolhaDeContato } from "@/hooks/useEscolhaDeContato";
import { useFiltrosNaUrl } from "@/hooks/useFiltrosNaUrl";
import { useOrgMemberNames, useOrgMembers } from "@/hooks/useOrgMembers";
import { useResultadoNaLista, type Salvo } from "@/hooks/useResultadoNaLista";
import { deInputLocal, foraDeBrasilia, limitesDoCampo, paraInputLocal } from "@/lib/horaDeBrasilia";
import { linkHttp } from "@/lib/linkSeguro";
import { FUSO, diaDeBrasilia, inicioDoDia, somarDias } from "@/lib/painel";
import {
  ESTADO_DA_ACAO, ROTULO_DA_ACAO, acaoPrincipal, jaPassou, outrasAcoes, situacaoDoLembrete, type AcaoDaReuniao,
} from "@/lib/reunioes";
import {
  APPOINTMENT_SOURCE_LABEL, APPOINTMENT_STATUS_LABEL, useAppointments, useDeleteAppointment, useSaveAppointment, useSetAppointmentStatus,
  type Appointment, type AppointmentStatus,
} from "@/hooks/useAgenda";
import { textoDoErro } from "@/lib/erroNaTela";

const TINTA = { color: "var(--via-tinta)" } as const;
const TINTA_2 = { color: "var(--via-tinta-2)" } as const;
// No meio da frase, o link se reconhece pelo sublinhado, e não só pela cor.
const LINK_NA_FRASE =
  "underline decoration-[color:var(--via-linha-forte)] underline-offset-[3px] transition-colors hover:decoration-[color:var(--via-tinta)]";

/** O link vem do Cal.com ou da agenda sincronizada: só vira link se for http(s), nunca javascript:. */
function LinkDaReuniao({ url }: { url: string | null }) {
  const href = linkHttp(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-9 items-center gap-1 text-sm font-medium underline-offset-2 hover:underline"
      style={TINTA}
    >
      <Video className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      Entrar
    </a>
  );
}
const SEM_CONTATO = "__none__";
const SEM_DONO = "__none__";
/** Quanto uma reunião pode durar, em minutos. */
const DURACAO = { min: 15, max: 240, padrao: 30 };
/** A semana na tela fica no endereço: voltar de um contato não leva à semana de hoje. */
const PADROES = { semana: "" };

/** A cor reforça o texto do estado: a encerrada bem ou mal se vê de longe. */
const TOM_DO_ESTADO: Record<AppointmentStatus, TomEstado> = {
  scheduled: "neutro",
  confirmed: "andamento",
  completed: "sucesso",
  no_show: "atencao",
  cancelled: "erro",
};

const ICONE_DA_ACAO: Record<AcaoDaReuniao, ReactNode> = {
  confirmar: <Check className="mr-2 h-4 w-4" strokeWidth={1.5} />,
  realizada: <CircleCheck className="mr-2 h-4 w-4" strokeWidth={1.5} />,
  remarcar: <CalendarClock className="mr-2 h-4 w-4" strokeWidth={1.5} />,
  nao_veio: <UserX className="mr-2 h-4 w-4" strokeWidth={1.5} />,
  cancelar: <CalendarX2 className="mr-2 h-4 w-4" strokeWidth={1.5} />,
  excluir: <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.5} />,
};
/** Só as que pedem confirmação têm nome para os testes. */
const TESTE_DA_ACAO: Partial<Record<AcaoDaReuniao, string>> = { cancelar: "agenda-cancel", excluir: "agenda-excluir" };

/* Os dias são os do calendário de Brasília ("AAAA-MM-DD"): a semana e os títulos não
   dependem do fuso de quem abre a tela. */

/** Meio-dia UTC do dia: formatado em UTC, escreve o próprio dia em qualquer fuso. */
function dataDoDia(dia: string): Date {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12));
}

/** A segunda-feira da semana do dia. */
function segundaDaSemana(dia: string): string {
  return somarDias(dia, -((dataDoDia(dia).getUTCDay() + 6) % 7));
}

/** A semana do dia que veio no endereço. Null se ele não é um dia: 31 de fevereiro voltaria outro. */
function semanaDoEndereco(dia: string): string | null {
  return /^20\d{2}-\d{2}-\d{2}$/.test(dia) && somarDias(dia, 0) === dia ? segundaDaSemana(dia) : null;
}

/** "terça-feira, 17 de novembro". */
function diaPorExtenso(dia: string): string {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(dataDoDia(dia));
}

/** "Terça-feira, 17 de novembro": só a primeira letra maiúscula (caixa de frase). */
function tituloDoDia(dia: string): string {
  const texto = diaPorExtenso(dia);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function diaCurto(dia: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).format(dataDoDia(dia));
}

const formatoDaHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
function hora(iso: string): string {
  return formatoDaHora.format(new Date(iso));
}

/** De minuto em minuto: a reunião que começa com a tela aberta troca a ação à vista. */
function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(relogio);
  }, []);
  return agora;
}

function contagem(n: number): string {
  if (n === 0) return "Nenhuma reunião nesta semana";
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? "reunião" : "reuniões"} nesta semana`;
}

type Janela = { aberta: boolean; editando: Appointment | null; vez: number };

/** Agenda: reuniões da semana (IA, manual e Cal.com), criar, remarcar, confirmar, cancelar, excluir e marcar presença. */
export default function AgendaPage() {
  const agora = useAgora();
  const [{ semana }, mudarFiltros] = useFiltrosNaUrl(PADROES);
  const estaSemana = segundaDaSemana(diaDeBrasilia(agora));
  const segunda = semanaDoEndereco(semana) ?? estaSemana;
  const irPara = (dia: string) => mudarFiltros({ semana: dia === estaSemana ? "" : dia });
  const domingo = somarDias(segunda, 6);
  const { data: reunioes, isLoading, error, dataUpdatedAt } = useAppointments(inicioDoDia(segunda), inicioDoDia(somarDias(segunda, 7)));
  const nomes = useOrgMemberNames();
  const mudar = useSetAppointmentStatus();
  const excluir = useDeleteAppointment();
  const [janela, setJanela] = useState<Janela>({ aberta: false, editando: null, vez: 0 });
  const [cancelando, setCancelando] = useState<Appointment | null>(null);
  const [excluindo, setExcluindo] = useState<Appointment | null>(null);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Appointment[]>();
    for (const r of reunioes ?? []) {
      const k = diaDeBrasilia(r.starts_at);
      mapa.set(k, [...(mapa.get(k) ?? []), r]);
    }
    return [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [reunioes]);

  // Salvou na janela: na semana da tela, a reunião acende na lista; fora dela, o aviso diz o dia.
  const diasSalvos = useRef(new Map<string, string>());
  const lista = useMemo(() => reunioes ?? [], [reunioes]);
  const { marcar, destaque } = useResultadoNaLista<Appointment>({
    todos: reunioes,
    versao: dataUpdatedAt ?? 0,
    visiveis: lista,
    chave: (r) => r.id,
    avisoSeEscondido: (_r, salvo) => {
      const dia = diasSalvos.current.get(salvo.id);
      const verbo = salvo.criado ? "marcada" : "remarcada";
      return dia ? `Reunião ${verbo} para ${diaPorExtenso(dia)}.` : `Reunião ${verbo}.`;
    },
  });

  useEffect(() => {
    if (!destaque) return;
    rolarAteDestaque(document.querySelector(`[data-testid="agenda-item-${destaque}"]`));
  }, [destaque]);

  const aoSalvar = (reuniao: Appointment, salvo: Salvo) => {
    diasSalvos.current.set(reuniao.id, diaDeBrasilia(reuniao.starts_at));
    marcar(salvo);
  };

  // Sem aviso de sucesso: o estado muda na linha. O erro continua avisando.
  const mudarEstado = async (r: Appointment, novo: AppointmentStatus) => {
    try {
      await mudar.mutateAsync({ id: r.id, status: novo });
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível atualizar. Tente de novo."));
    }
  };

  const abrirJanela = (editando: Appointment | null) => setJanela((j) => ({ aberta: true, editando, vez: j.vez + 1 }));

  const agir = (r: Appointment, acao: AcaoDaReuniao) => {
    if (acao === "remarcar") abrirJanela(r);
    else if (acao === "cancelar") setCancelando(r);
    else if (acao === "excluir") setExcluindo(r);
    else void mudarEstado(r, ESTADO_DA_ACAO[acao]);
  };

  const confirmarCancelamento = () => {
    if (cancelando) void mudarEstado(cancelando, "cancelled");
    setCancelando(null);
  };

  const confirmarExclusao = async () => {
    if (!excluindo) return;
    try {
      await excluir.mutateAsync(excluindo.id);
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível excluir. Tente de novo."));
      throw e;
    }
  };

  const rotulo = `${diaCurto(segunda)} a ${diaCurto(domingo)}`;
  const naSemana = (reunioes ?? []).filter((r) => r.status !== "cancelled").length;

  return (
    <AppShell>
      <div data-testid="agenda-page">
        {/* A grade da semana pede mais largura que as outras telas. */}
        <Pagina largura="larga">
          <CabecalhoDaTela
            titulo="Agenda"
            resumo={reunioes ? contagem(naSemana) : undefined}
            acoes={
              <>
                <BotaoLink to="/settings/agenda" variante="discreto" icone={<Settings2 size={18} strokeWidth={1.75} />}>
                  Configurar<span className="max-sm:sr-only"> agenda</span>
                </BotaoLink>
                <Botao icone={<Plus size={18} strokeWidth={1.75} />} onClick={() => abrirJanela(null)} data-testid="agenda-new">
                  Nova reunião
                </Botao>
              </>
            }
          >
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <BotaoIcone
                rotulo="Semana anterior"
                icone={<ChevronLeft size={20} strokeWidth={1.5} />}
                onClick={() => irPara(somarDias(segunda, -7))}
              />
              <span className="min-w-0 flex-1 text-center text-sm sm:min-w-[9.5rem] font-medium tabular-nums" style={TINTA} aria-live="polite" data-testid="agenda-week">
                {rotulo}
              </span>
              <BotaoIcone
                rotulo="Próxima semana"
                icone={<ChevronRight size={20} strokeWidth={1.5} />}
                onClick={() => irPara(somarDias(segunda, 7))}
              />
              {/* 40 px, como as setas ao lado. */}
              <Botao variante="contorno" onClick={() => irPara(estaSemana)}>
                Hoje
              </Botao>
            </div>
          </CabecalhoDaTela>

          <div className="space-y-4" data-entrada style={{ "--via-ordem": 2 } as CSSProperties}>
            {error ? (
              <ErrorState title="Não foi possível carregar a agenda" error={error} />
            ) : isLoading ? (
              <Esqueleto forma="bloco" altura={160} raio="item" />
            ) : porDia.length === 0 ? (
              <EstadoVazio
                forma="lista"
                icone={<CalendarDays size={20} strokeWidth={1.5} />}
                oQueFalta="A semana está livre"
                porQueImporta="As reuniões marcadas pela IA, pela equipe e pelo Cal.com aparecem aqui, com lembrete e controle de presença."
                acao={
                  <Botao variante="contorno" icone={<Plus size={18} strokeWidth={1.75} />} onClick={() => abrirJanela(null)}>
                    Nova reunião
                  </Botao>
                }
              />
            ) : (
              porDia.map(([dia, doDia]) => (
                <section key={dia} className="via-card p-4" aria-labelledby={`agenda-titulo-${dia}`} data-testid={`agenda-dia-${dia}`}>
                  <h2 id={`agenda-titulo-${dia}`} className="mb-2 text-sm font-medium" style={TINTA}>
                    {tituloDoDia(dia)}
                  </h2>
                  <ul className="divide-y" style={{ borderColor: "var(--via-linha)" }} data-via-mask>
                    {doDia.map((r) => {
                      const st = r.status as AppointmentStatus;
                      const comecou = jaPassou(r.starts_at, agora);
                      const principal = acaoPrincipal(st, comecou);
                      const outras = outrasAcoes(st, comecou);
                      const contato = r.contacts ? [r.contacts.first_name, r.contacts.last_name].filter(Boolean).join(" ") : null;
                      const ocupada = mudar.isPending && mudar.variables?.id === r.id;
                      const lembrete = situacaoDoLembrete(r);
                      const dePe = st === "scheduled" || st === "confirmed";
                      return (
                        // O canto arredondado só vem com o destaque: com o divide-y, as pontas
                        // dos divisores ficavam curvas. No celular, o "..." fica no canto de
                        // cima, à direita da hora, e não cai sozinho numa linha.
                        <li
                          key={r.id}
                          className={cx(
                            "relative flex flex-wrap items-center gap-x-4 gap-y-2 px-2 py-3",
                            destaque === r.id && cx(CLASSE_DE_DESTAQUE, "rounded-[10px]"),
                          )}
                          data-testid={`agenda-item-${r.id}`}
                        >
                          <span className="w-full shrink-0 pr-10 text-sm tabular-nums sm:w-28 sm:pr-0" style={TINTA}>
                            {hora(r.starts_at)} às {hora(r.ends_at)}
                          </span>
                          <div className="min-w-0 flex-1 basis-56">
                            <p className="text-sm font-medium" style={TINTA}>{r.title}</p>
                            <p className="text-xs" style={TINTA_2}>
                              {contato ? (
                                <Link to={`/contacts/${r.contact_id}`} className={LINK_NA_FRASE} style={TINTA}>
                                  {contato}
                                </Link>
                              ) : (
                                "Sem contato"
                              )}
                              {r.owner_id ? ` · ${nomes.get(r.owner_id) ?? "responsável"}` : ""} · marcada {APPOINTMENT_SOURCE_LABEL[r.source] ?? r.source}
                              {lembrete.enviado ? " · lembrete enviado" : ""}
                              {r.calendar_sync_status === "error"
                                ? ` · ${textoDoErro(r.calendar_sync_error, "o calendário não foi atualizado", "calendário")}`
                                : ""}
                            </p>
                            {/* Depois da reunião, o lembrete que não saiu já não importa. */}
                            {dePe && lembrete.falha ? (
                              <p className="mt-0.5 text-xs" style={TINTA_2} data-testid="agenda-lembrete-falhou">{lembrete.falha}</p>
                            ) : null}
                          </div>
                          {/* Largura mínima e o Estado primeiro: ele fica numa coluna só, com ou
                              sem botão e "Entrar" ao lado. */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:min-w-[24rem]" data-testid="agenda-item-lado">
                            <Estado
                              tom={TOM_DO_ESTADO[st] ?? "neutro"}
                              rotulo={APPOINTMENT_STATUS_LABEL[st] ?? r.status}
                              className="min-w-[8.5rem]"
                            />
                            <LinkDaReuniao url={r.meeting_url} />
                            {principal ? (
                              <Botao variante="contorno" tamanho="compacto" carregando={ocupada} onClick={() => agir(r, principal)}>
                                {ROTULO_DA_ACAO[principal]}
                              </Botao>
                            ) : null}
                            {outras.length > 0 ? (
                              <div className="absolute right-2 top-2 sm:static" data-testid="agenda-mais-lugar">
                                <MenuDaLinha rotulo={`Mais ações para ${r.title}`} testId="agenda-mais">
                                  {outras.map((acao) => (
                                    <DropdownMenuItem
                                      key={acao}
                                      onSelect={() => agir(r, acao)}
                                      data-testid={TESTE_DA_ACAO[acao]}
                                    >
                                      {ICONE_DA_ACAO[acao]}
                                      {ROTULO_DA_ACAO[acao]}
                                    </DropdownMenuItem>
                                  ))}
                                </MenuDaLinha>
                              </div>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </Pagina>
      </div>

      <AlertDialog open={!!cancelando} onOpenChange={(aberto) => !aberto && setCancelando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta reunião?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelando ? `"${cancelando.title}" fica na agenda como cancelada. Depois disso, dá para excluir.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarCancelamento} data-testid="agenda-cancel-confirmar">
              Cancelar reunião
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Confirmar
        aberto={!!excluindo}
        titulo="Excluir esta reunião?"
        descricao={excluindo ? `"${excluindo.title}" sai da agenda e do histórico. Não dá para desfazer.` : null}
        acao="Excluir reunião"
        aoConfirmar={confirmarExclusao}
        aoFechar={() => setExcluindo(null)}
        testId="agenda-excluir-janela"
      />

      {/* A chave nova a cada abertura: a janela nasce com os dados da reunião escolhida. */}
      <ReuniaoDialog
        key={janela.vez}
        aberto={janela.aberta}
        editando={janela.editando}
        aoFechar={() => setJanela((j) => ({ ...j, aberta: false }))}
        aoSalvar={aoSalvar}
      />
    </AppShell>
  );
}

/** Achar e escolher o contato. Só existe com a janela aberta: fechada, a Agenda não lê contatos. */
function ContatoDaReuniao({ aoEscolher }: { aoEscolher: (id: string | null) => void }) {
  const { busca, setBusca, contato, escolher, opcoes, erro } = useEscolhaDeContato();
  return (
    <div className="space-y-1">
      <Label>Contato</Label>
      <Input
        placeholder="Nome, e-mail ou telefone"
        aria-label="Buscar contato"
        aria-describedby={erro ? "ag-contato-erro" : undefined}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        data-testid="agenda-contact-search"
      />
      {erro ? <p id="ag-contato-erro" role="alert" className="text-sm text-destructive">{erro}</p> : null}
      <Select
        value={contato?.id ?? SEM_CONTATO}
        onValueChange={(v) => {
          escolher(v);
          aoEscolher(v === SEM_CONTATO ? null : v);
        }}
      >
        <SelectTrigger aria-label="Contato" data-testid="agenda-contact"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_CONTATO}>Sem contato</SelectItem>
          {opcoes.map((o) => <SelectItem key={o.id} value={o.id}>{o.detalhe ? `${o.nome} · ${o.detalhe}` : o.nome}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function ReuniaoDialog({
  aberto, editando, aoFechar, aoSalvar,
}: {
  aberto: boolean;
  editando: Appointment | null;
  aoFechar: () => void;
  aoSalvar: (reuniao: Appointment, salvo: Salvo) => void;
}) {
  const { user } = useAuth();
  const salvar = useSaveAppointment();
  const { data: membros } = useOrgMembers();
  // A duração de hoje vale mesmo fora dos limites: a que veio do Cal.com pode ter outro tamanho.
  const duracaoDeHoje = editando ? Math.round((new Date(editando.ends_at).getTime() - new Date(editando.starts_at).getTime()) / 60_000) : DURACAO.padrao;
  const [form, setForm] = useState(() => ({
    title: editando?.title ?? "", contact_id: editando?.contact_id ?? null, owner_id: editando?.owner_id ?? user?.id ?? null,
    starts_at: paraInputLocal(editando ? new Date(editando.starts_at) : new Date(Date.now() + 60 * 60_000)),
    duration: String(duracaoDeHoje),
    description: editando?.description ?? "", location: editando?.location ?? "",
  }));

  const gravar = async () => {
    const inicio = deInputLocal(form.starts_at);
    if (!inicio) {
      toast.error("Confira a data e a hora da reunião.");
      return;
    }
    const minutos = Math.round(Number(form.duration));
    if (minutos !== duracaoDeHoje && !(minutos >= DURACAO.min && minutos <= DURACAO.max)) {
      toast.error(`A duração vai de ${DURACAO.min} a ${DURACAO.max} minutos.`);
      return;
    }
    // Antes de gravar: a recarga da lista depois deste instante já traz a reunião.
    const desde = Date.now();
    try {
      const salva = await salvar.mutateAsync({
        id: editando?.id, title: form.title, contact_id: form.contact_id, owner_id: form.owner_id, starts_at: inicio.toISOString(),
        duration_minutes: minutos, description: form.description, location: form.location, deal_id: editando?.deal_id ?? null,
      });
      aoSalvar(salva, { id: salva.id, criado: !editando, desde });
      aoFechar();
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível salvar. Tente de novo."));
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" data-testid="agenda-dialog">
        <DialogHeader>
          <DialogTitle>{editando ? "Remarcar reunião" : "Nova reunião"}</DialogTitle>
          <DialogDescription>{editando ? "Escolha o novo dia e horário." : "Defina título, início, duração e contato."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1">
            <Label htmlFor="ag-titulo">Título</Label>
            <Input id="ag-titulo" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="agenda-title" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ag-inicio">Início</Label>
              <Input
                id="ag-inicio"
                type="datetime-local"
                {...limitesDoCampo()}
                value={form.starts_at}
                onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
                aria-describedby={foraDeBrasilia() ? "ag-inicio-fuso" : undefined}
                data-testid="agenda-start"
              />
              {foraDeBrasilia() ? (
                <p id="ag-inicio-fuso" className="text-xs" style={TINTA_2} data-testid="agenda-start-fuso">
                  No horário de Brasília.
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="ag-dur">Duração (min)</Label>
              <Input id="ag-dur" type="number" min={DURACAO.min} max={DURACAO.max} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
            </div>
          </div>
          {!editando && <ContatoDaReuniao aoEscolher={(id) => setForm((f) => ({ ...f, contact_id: id }))} />}
          <div className="space-y-1">
            <Label>Responsável</Label>
            <Select value={form.owner_id ?? SEM_DONO} onValueChange={(v) => setForm({ ...form, owner_id: v === SEM_DONO ? null : v })}>
              <SelectTrigger aria-label="Responsável"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_DONO}>Sem responsável</SelectItem>
                {(membros ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ag-local">Local ou link (opcional)</Label>
            <Input id="ag-local" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ag-desc">Descrição (opcional)</Label>
            <Textarea id="ag-desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
            <Button onClick={gravar} disabled={salvar.isPending || !form.title.trim()} data-testid="agenda-save" data-via-event="salvar_compromisso">{editando ? "Remarcar" : "Marcar"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
