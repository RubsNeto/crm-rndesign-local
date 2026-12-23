import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ArrowDown, ArrowRightLeft, Bot, CalendarClock, LayoutTemplate, Link2, MessageCircle, Send, StickyNote, UserCheck, X,
} from "lucide-react";
import { Botao, BotaoIcone, CONSULTA_DO_CELULAR, useMidia, type Classes } from "@/components/via";
import { MaisAcoes } from "@/components/listas/MaisAcoes";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Agendadas } from "@/components/whatsapp/Agendadas";
import { Bolha } from "@/components/whatsapp/Bolha";
import { IaParada } from "@/components/whatsapp/IaParada";
import { WhatsAppStatusBadge } from "@/components/whatsapp/WhatsAppStatusBadge";
import { ChannelBadge } from "@/components/whatsapp/ChannelBadge";
import { LinkContactDialog } from "@/components/whatsapp/LinkContactDialog";
import { ReportAIResponseDialog } from "@/components/whatsapp/ReportAIResponseDialog";
import { TransferDialog } from "@/components/whatsapp/TransferDialog";
import { SendTemplateDialog } from "@/components/whatsapp/SendTemplateDialog";
import { QuickReplyPicker, type QuickReplyPickerHandle } from "@/components/whatsapp/QuickReplyPicker";
import { ScheduleMessageDialog } from "@/components/contacts/ScheduleMessageDialog";
import { Confirmar } from "@/components/settings/Confirmar";
import { useAuth } from "@/hooks/useAuth";
import { useMarkRead, useMessages, useUpdateConversation, type Conversation } from "@/hooks/useConversations";
import { useEnvios } from "@/hooks/useEnvios";
import { useNpsConfig } from "@/hooks/useNps";
import { aplicarVariaveis, type QuickReply } from "@/hooks/useQuickReplies";
import type { DestinoDoRascunho } from "@/lib/assistente/rascunho";
import { alvoDaMensagem } from "@/lib/assistente/roteiro";
import { textoDoErro } from "@/lib/erroNaTela";
import { comEnvios, type MensagemNaTela } from "@/lib/mensagensDaConversa";
import { conversationName, telefoneDaConversa } from "@/lib/nomeDaConversa";
import { conversaUsaTemplate, janelaFechada } from "@/lib/templateWhatsapp";
import estilos from "./Conversas.module.css";

const s = estilos as Classes<"link">;

/**
 * Um botão da barra do campo de escrever. No celular só o ícone (a dica diz o nome):
 * com o texto, os três não cabem numa linha de 390 px e o campo perderia altura.
 */
function AcaoDoCampo({
  celular,
  rotulo,
  icone,
  pressionado,
  onClick,
  testId,
}: {
  celular: boolean;
  rotulo: string;
  icone: ReactNode;
  /** Só no botão que liga e desliga (a nota interna). */
  pressionado?: boolean;
  onClick: () => void;
  testId?: string;
}) {
  const variante = pressionado ? "suave" : "contorno";
  if (celular) {
    return (
      <BotaoIcone
        rotulo={rotulo}
        variante={variante}
        pressionado={pressionado}
        icone={icone}
        onClick={onClick}
        data-testid={testId}
      />
    );
  }
  return (
    <Botao variante={variante} icone={icone} aria-pressed={pressionado} onClick={onClick} data-testid={testId}>
      {rotulo}
    </Botao>
  );
}

/**
 * Rola só o histórico até a última mensagem. O scrollIntoView rolaria também quem está
 * em volta: na aba Conversa do negócio, a janela pularia para baixo e o topo sumiria.
 */
function rolarAteOFim(historico: HTMLElement | null) {
  if (!historico) return;
  if (typeof historico.scrollTo === "function") {
    historico.scrollTo({ top: historico.scrollHeight, behavior: "smooth" });
  } else {
    historico.scrollTop = historico.scrollHeight;
  }
}

/** Tão perto do fim do histórico que a pessoa está acompanhando a conversa, e não lendo o que passou. */
const PERTO_DO_FIM_PX = 120;

interface Props {
  conversation: Conversation;
  /** A mensagem do link (`&mensagem=`): fica à vista, e o painel não rola para o fim. */
  mensagemEmFoco?: string | null;
  /**
   * O rascunho do Seu dia (src/lib/assistente/rascunho.ts): vai para o campo uma
   * vez por `id`, com o foco. Nada é enviado: quem envia é a pessoa.
   */
  rascunho?: { id: string; texto: string } | null;
  /**
   * Diz o que o campo fez com o rascunho: entrou, não havia campo, ou a pessoa
   * já tinha escrito (o texto dela fica). O aviso fica com quem deu o rascunho.
   */
  aoUsarRascunho?: (id: string, destino: DestinoDoRascunho) => void;
}

export function MessagePanel({ conversation, mensagemEmFoco = null, rascunho = null, aoUsarRascunho }: Props) {
  const { data: messages, isLoading, isFetching: buscandoMensagens } = useMessages(conversation.id);
  const { envios, enviar, tentarDeNovo, apagar } = useEnvios(conversation);
  const historico = useMemo(() => comEnvios(messages ?? [], envios), [messages, envios]);
  const agendadasNaConversa = useMemo(
    () => new Set(historico.flatMap((m) => m.scheduled_message_id ?? [])),
    [historico],
  );
  const refazer = useCallback(
    (m: MensagemNaTela) => tentarDeNovo({ id: m.id, texto: m.content ?? "", nota: m.is_internal_note }),
    [tentarDeNovo],
  );
  const updateConversation = useUpdateConversation();
  const { mutate: marcarComoLida } = useMarkRead();

  const [text, setText] = useState("");
  const [isNote, setIsNote] = useState(false);
  // Respostas rápidas: "/..." no início do composer abre a lista; o handler de
  // teclado vem do picker via ref para as setas/Enter não enviarem a mensagem.
  const [pickerFechado, setPickerFechado] = useState(false);
  const pickerRef = useRef<QuickReplyPickerHandle | null>(null);
  const pickerAberto = !isNote && !pickerFechado && text.startsWith("/") && !text.includes("\n");
  const [transferOpen, setTransferOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [agendarOpen, setAgendarOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [reportando, setReportando] = useState<string | null>(null);
  const [encerrando, setEncerrando] = useState(false);

  // Reportar é ação de quem cuida da qualidade do atendimento, não do agente
  // que está na conversa.
  const { isAdmin, profile, user } = useAuth();
  const celular = useMidia(CONSULTA_DO_CELULAR);
  const dicaId = useId();
  const podeReportar = isAdmin || profile?.crm_role === "gerente" || profile?.crm_role === "diretor";

  // Com a conversa à vista, o que chega já está lido. Com o CRM em outra aba, só quando a pessoa volta.
  const naoLidas = conversation.unread_count;
  useEffect(() => {
    if (!naoLidas) return;
    const ler = () => {
      if (document.visibilityState !== "hidden") marcarComoLida(conversation.id);
    };
    ler();
    document.addEventListener("visibilitychange", ler);
    return () => document.removeEventListener("visibilitychange", ler);
  }, [conversation.id, naoLidas, marcarComoLida]);

  const historicoRef = useRef<HTMLDivElement>(null);
  const noFim = useRef(true);
  const [chegouAbaixo, setChegouAbaixo] = useState(false);
  const irParaOFim = () => {
    noFim.current = true;
    setChegouAbaixo(false);
    rolarAteOFim(historicoRef.current);
  };
  const aoRolar = () => {
    const h = historicoRef.current;
    if (!h) return;
    noFim.current = h.scrollHeight - h.scrollTop - h.clientHeight < PERTO_DO_FIM_PX;
    if (noFim.current) setChegouAbaixo(false);
  };

  // A mensagem do link já mostrada: o `mensagem=` fica na URL depois do show, e ela só rola uma vez.
  const emFoco = useRef<string | null>(null);
  const ultimaVista = useRef<string | null>(null);
  const ultima = historico[historico.length - 1];
  const nossa = ultima?.direction === "outbound";
  useEffect(() => {
    if (mensagemEmFoco && emFoco.current !== mensagemEmFoco) {
      // Sem montar seletor com o id da URL: um id torto não quebra a busca.
      const alvo = alvoDaMensagem(mensagemEmFoco);
      const bolha = Array.from(historicoRef.current?.querySelectorAll<HTMLElement>("[data-assistente-alvo]") ?? [])
        .find((el) => el.getAttribute("data-assistente-alvo") === alvo);
      if (!bolha) return;
      emFoco.current = mensagemEmFoco;
      ultimaVista.current = ultima?.id ?? null;
      bolha.scrollIntoView({ behavior: "auto", block: "center" });
      return;
    }
    // Só a mensagem nova rola: o "entregue" e o "lida" mudam o histórico sem mexer na leitura.
    if (!ultima || ultimaVista.current === ultima.id) return;
    const primeira = ultimaVista.current === null;
    ultimaVista.current = ultima.id;
    if (primeira || noFim.current || nossa) irParaOFim();
    else setChegouAbaixo(true);
  }, [historico, ultima, nossa, mensagemEmFoco]);

  const usarResposta = (r: QuickReply) => {
    // O texto substitui o campo inteiro, com as variáveis do contato resolvidas.
    // O agente ainda revisa antes de enviar: nada vai automático.
    setText(aplicarVariaveis(r.message, {
      "contact.first_name": conversation.contact?.first_name,
      "contact.last_name": conversation.contact?.last_name,
      "contact.name": conversation.contact
        ? [conversation.contact.first_name, conversation.contact.last_name].filter(Boolean).join(" ")
        : conversation.channel_contact_name,
    }));
    setPickerFechado(true);
  };

  const handleSend = () => {
    const content = text.trim();
    if (!content) return;
    // O campo esvazia na hora: a mensagem já aparece no histórico, e a próxima pode ser escrita.
    enviar(content, isNote);
    setText("");
    campoRef.current?.focus();
  };

  const changeStatus = async (status: Conversation["status"]) => {
    try {
      // Sem aviso de sucesso: o selo e a ação do topo mudam na hora.
      await updateConversation.mutateAsync({
        id: conversation.id,
        status,
        // Assumir (ou reabrir) uma conversa que não é de ninguém: ela fica com quem clicou.
        ...(status === "human_takeover" && !conversation.assigned_to && user ? { assigned_to: user.id } : {}),
      });
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível atualizar a conversa. Tente de novo."));
      throw error;
    }
  };
  // O erro já foi avisado: só a janela de encerrar precisa saber dele, para ficar aberta.
  const mudarStatus = (status: Conversation["status"]) => void changeStatus(status).catch(() => undefined);

  // Encerrar pode mandar a pesquisa de satisfação ao cliente: quem encerra sabe antes.
  // A mesma regra do banco (conversas_para_a_pesquisa): só vai a quem escreveu.
  const { data: pesquisa } = useNpsConfig();
  const vaiAPesquisa = !!pesquisa?.is_active
    && (pesquisa.active_channels ?? ["whatsapp"]).includes(conversation.channel)
    && !conversation.nps_em && !conversation.is_demo && !conversation.import_id
    && historico.some((m) => m.direction === "inbound");

  const name = conversationName(conversation);
  const telefone = telefoneDaConversa(conversation);

  // WhatsApp oficial: passadas 24h da última mensagem do cliente, texto livre
  // não é entregue. O campo de texto dá lugar ao envio de modelo (a nota
  // interna continua, porque não sai para o cliente). Demonstração fica de
  // fora: lá o envio é simulado e não há janela para respeitar.
  const usaTemplate = conversaUsaTemplate(conversation) && !conversation.is_demo;
  // Sem as mensagens carregadas (ainda buscando ou a leitura falhou) não dá
  // para afirmar que a janela fechou: o campo de texto fica.
  const janelaPassou = usaTemplate && !!messages && janelaFechada(messages);
  const soTemplate = janelaPassou && !isNote;
  const podeMandar = conversation.status !== "closed" && !janelaPassou;
  const tags = Array.isArray(conversation.tags) ? (conversation.tags as string[]) : [];

  // O rascunho do Seu dia entra no campo uma vez. Sem campo (encerrada ou janela
  // fechada), é descartado: escondido no estado, voltaria como nota interna.
  const campoRef = useRef<HTMLTextAreaElement>(null);
  const rascunhoVisto = useRef<string | null>(null);
  // O último rascunho posto no campo: intocado, ele não é texto da pessoa e um rascunho novo pode trocá-lo.
  const ultimoRascunho = useRef<string | null>(null);
  useEffect(() => {
    if (!rascunho || rascunhoVisto.current === rascunho.id) return;
    const encerrada = conversation.status === "closed";
    // No WhatsApp oficial, o campo depende da janela: espera a leitura das mensagens.
    if (!encerrada && usaTemplate && buscandoMensagens) return;
    rascunhoVisto.current = rascunho.id;
    if (encerrada || janelaPassou) {
      aoUsarRascunho?.(rascunho.id, "sem_campo");
      return;
    }
    // O que a pessoa escreveu fica: o rascunho não passa por cima.
    if (text.trim() && text !== ultimoRascunho.current) {
      aoUsarRascunho?.(rascunho.id, "campo_com_texto");
      return;
    }
    // É resposta ao cliente: sai da nota interna. E um "/" no começo é texto, não busca.
    setIsNote(false);
    setPickerFechado(true);
    setText(rascunho.texto);
    ultimoRascunho.current = rascunho.texto;
    campoRef.current?.focus();
    aoUsarRascunho?.(rascunho.id, "entrou");
  }, [rascunho, conversation.status, usaTemplate, buscandoMensagens, janelaPassou, aoUsarRascunho, text]);

  return (
    <div className="flex h-full flex-col">
      {/* Topo: quem é, o estado e só a ação do momento à vista; o resto fica no "...". */}
      <div className="shrink-0 border-b p-3" style={{ borderColor: "var(--via-linha)" }}>
        {/* Linha 1: o nome, com a ação do momento e o "..." ao lado. Linha 2: o canal, o status e o
            telefone, na largura toda (ou ao lado do "Vincular contato", quando ele aparece). Assim
            os selos nunca ficam por baixo dos botões, nem no celular nem na coluna estreita.
            Nome, selos e telefone ficam na máscara da telemetria; os botões, fora dela (o
            `contents` deixa a máscara sem caixa própria, e tudo na mesma grade). */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
          <div className="contents" data-via-mask>
            <p className="col-start-1 row-start-1 min-w-0 truncate font-medium" style={{ color: "var(--via-tinta)" }}>
              {name}
            </p>
            <div
              className={`${conversation.contact ? "col-span-2" : "col-start-1"} row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs`}
            >
              <span className="hidden shrink-0 sm:inline-flex">
                <ChannelBadge channel={conversation.channel} showLabel />
              </span>
              <span className="inline-flex shrink-0 sm:hidden">
                <ChannelBadge channel={conversation.channel} />
              </span>
              <WhatsAppStatusBadge status={conversation.status} />
              {telefone && (
                <span className="min-w-0 truncate" style={{ color: "var(--via-tinta-3)" }}>{telefone}</span>
              )}
              {conversation.status === "ai_active" && !conversation.is_demo && (
                <IaParada contaId={conversation.channel_account_id} />
              )}
            </div>
          </div>
          {!conversation.contact && (
            <button
              type="button"
              onClick={() => setLinkOpen(true)}
              className={`${s.link} col-start-2 row-start-2 min-w-0 justify-self-end text-xs`}
            >
              <Link2 className="h-3 w-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span className="truncate">Vincular contato</span>
            </button>
          )}

          <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-1">
            {conversation.status === "ai_active" && (
              <Botao
                variante="contorno"
                icone={<UserCheck size={18} strokeWidth={1.75} />}
                className="[&_[data-rotulo]]:whitespace-nowrap"
                onClick={() => mudarStatus("human_takeover")}
                disabled={updateConversation.isPending}
                data-via-event="assumir_conversa"
              >
                Assumir
              </Botao>
            )}
            {conversation.status === "human_takeover" && (
              <Botao
                variante="contorno"
                icone={<Bot size={18} strokeWidth={1.75} />}
                className="[&_[data-rotulo]]:whitespace-nowrap"
                onClick={() => mudarStatus("ai_active")}
                disabled={updateConversation.isPending}
                aria-label="Devolver para IA"
                data-via-event="devolver_para_ia"
              >
                {/* No celular o texto encurta para o nome caber; o leitor de tela ouve o nome inteiro. */}
                <span className="sm:hidden">Devolver</span>
                <span className="hidden sm:inline">Devolver para IA</span>
              </Botao>
            )}
            {conversation.status !== "closed" && (
              <MaisAcoes rotulo="Mais ações da conversa" testId="conversa-mais-acoes">
                <DropdownMenuItem onSelect={() => setTransferOpen(true)} data-testid="conversa-transferir">
                  <ArrowRightLeft className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Transferir
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => (vaiAPesquisa ? setEncerrando(true) : mudarStatus("closed"))}
                  data-testid="conversa-encerrar"
                >
                  <X className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Encerrar
                </DropdownMenuItem>
              </MaisAcoes>
            )}
          </div>
        </div>

        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full px-2 py-0.5 text-xs"
                style={{ background: "var(--via-surface)", color: "var(--via-text-body)" }}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Histórico: única parte que rola. Cabeçalho e composer ficam fixos. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div ref={historicoRef} onScroll={aoRolar} className="via-scroll min-h-0 flex-1 space-y-2 p-4" data-via-mask>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-1/2" />
              <Skeleton className="ml-auto h-12 w-1/2" />
            </div>
          ) : historico.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <MessageCircle className="mb-2 h-6 w-6" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
              <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
                Nenhuma mensagem nesta conversa ainda.
              </p>
            </div>
          ) : (
            historico.map((mensagem) => (
              <Bolha
                key={mensagem.id}
                mensagem={mensagem}
                aoReportar={podeReportar ? setReportando : undefined}
                aoTentarDeNovo={podeMandar || mensagem.is_internal_note ? refazer : undefined}
                aoApagar={apagar}
              />
            ))
          )}
          {conversation.contact && (
            <Agendadas contatoId={conversation.contact.id} jaNaConversa={agendadasNaConversa} />
          )}
        </div>
        {chegouAbaixo && (
          <Botao
            tamanho="compacto"
            icone={<ArrowDown size={16} strokeWidth={1.75} />}
            className="absolute bottom-3 left-1/2 -translate-x-1/2"
            onClick={irParaOFim}
            data-testid="conversa-mensagem-nova"
          >
            Mensagem nova
          </Botao>
        )}
      </div>

      {/* Aviso de demonstração: o composer parece igual ao real, então sem este
          aviso a pessoa acredita que mandou mensagem para o cliente. */}
      {conversation.is_demo && (
        <div
          className="shrink-0 border-t px-4 py-2 text-center text-xs"
          data-testid="inbox-aviso-demo"
          style={{
            borderColor: "var(--via-border)",
            background: "var(--via-surface)",
            color: "var(--via-text-muted)",
          }}
        >
          Conversa de demonstração. Os envios são simulados e nada sai para o cliente.
        </div>
      )}

      {/* Composer */}
      {conversation.status === "closed" ? (
        <div className="shrink-0 border-t p-4 text-center" style={{ borderColor: "var(--via-border)" }}>
          <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
            Conversa encerrada.{" "}
            <button
              type="button"
              className={s.link}
              onClick={() => mudarStatus("human_takeover")}
              disabled={updateConversation.isPending}
            >
              Reabrir para responder
            </button>
          </p>
        </div>
      ) : (
        <div className="shrink-0 border-t p-3" style={{ borderColor: "var(--via-border)" }}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <AcaoDoCampo
              celular={celular}
              rotulo="Nota interna"
              icone={<StickyNote size={celular ? 20 : 18} strokeWidth={1.75} />}
              pressionado={isNote}
              onClick={() => setIsNote((v) => !v)}
            />
            {/* Agendar exige contato do CRM: a mensagem programada pertence ao
                contato, e conversa sem vínculo não tem onde pendurá-la. */}
            {conversation.contact && (
              <AcaoDoCampo
                celular={celular}
                rotulo="Agendar"
                icone={<CalendarClock size={celular ? 20 : 18} strokeWidth={1.75} />}
                onClick={() => setAgendarOpen(true)}
                testId="inbox-agendar-mensagem"
              />
            )}
            {usaTemplate && (
              <AcaoDoCampo
                celular={celular}
                rotulo="Modelo"
                icone={<LayoutTemplate size={celular ? 20 : 18} strokeWidth={1.75} />}
                onClick={() => setTemplateOpen(true)}
                testId="inbox-template"
              />
            )}
            {isNote ? (
              <span className="text-xs" style={{ color: "var(--via-tinta-3)" }}>
                Visível só para a equipe. Não vai ao cliente.
              </span>
            ) : !soTemplate ? (
              // A dica fica fora do campo: o placeholder some ao digitar. No celular ela só vai
              // para o leitor de tela (aria-describedby): ao lado dos ícones, quebraria a linha.
              <span id={dicaId} className="ml-auto hidden text-xs sm:inline" style={{ color: "var(--via-tinta-3)" }}>
                {conversation.status === "ai_active"
                  ? "Ao enviar, você assume a conversa"
                  : "Digite / para as respostas rápidas"}
              </span>
            ) : null}
          </div>
          {soTemplate ? (
            <div
              // No celular, a mesma folga da caixa de mensagem: o botão da assistente fica à direita.
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2 max-[899px]:pr-5"
              style={{ background: "var(--via-surface)" }}
              data-testid="inbox-janela-fechada"
            >
              <p className="min-w-0 flex-1 text-sm" style={{ color: "var(--via-text-body)" }}>
                Passaram 24h desde a última mensagem de {name}. Até a pessoa responder, o WhatsApp
                só entrega modelo aprovado.
              </p>
              <Botao
                icone={<Send size={18} strokeWidth={1.75} />}
                onClick={() => setTemplateOpen(true)}
                data-testid="inbox-enviar-template"
              >
                Enviar modelo
              </Botao>
            </div>
          ) : (
          // No celular, o botão da assistente fica embaixo à direita, acima do dock: a folga à
          // direita deixa o Enviar fora dele quando a caixa passa por ali.
          <div className="relative flex items-end gap-2 max-[899px]:pr-5" data-testid="inbox-caixa">
            {pickerAberto && (
              <QuickReplyPicker
                busca={text.slice(1)}
                onSelect={usarResposta}
                onRegister={(h) => { pickerRef.current = h; }}
              />
            )}
            <Textarea
              ref={campoRef}
              rows={2}
              aria-label={isNote ? "Nota interna" : "Mensagem"}
              aria-describedby={isNote ? undefined : dicaId}
              placeholder={isNote ? "Escreva uma nota interna" : "Escreva uma mensagem"}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                // Reabrir a lista ao digitar de novo depois de um Esc.
                if (!e.target.value.startsWith("/")) setPickerFechado(false);
              }}
              onKeyDown={(e) => {
                if (pickerAberto) {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setPickerFechado(true);
                    return;
                  }
                  if (pickerRef.current?.handleKey(e)) {
                    e.preventDefault();
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              className="flex-1 resize-none"
            />
            <Botao
              onClick={handleSend}
              disabled={!text.trim()}
              icone={<Send size={18} strokeWidth={1.75} />}
              data-via-event={isNote ? "anotar" : "enviar_mensagem"}
            >
              {isNote ? "Anotar" : "Enviar"}
            </Botao>
          </div>
          )}
        </div>
      )}

      <Confirmar
        aberto={encerrando}
        titulo="Encerrar a conversa?"
        descricao={pesquisa?.delay_minutes
          ? `O cliente recebe a pesquisa de satisfação em ${pesquisa.delay_minutes} min.`
          : "O cliente recebe a pesquisa de satisfação em seguida."}
        acao="Encerrar conversa"
        aoConfirmar={() => changeStatus("closed")}
        aoFechar={() => setEncerrando(false)}
        testId="encerrar-conversa"
      />
      <ReportAIResponseDialog messageId={reportando} onOpenChange={(aberto) => !aberto && setReportando(null)} />
      <TransferDialog
        conversation={transferOpen ? conversation : null}
        onOpenChange={setTransferOpen}
      />
      <LinkContactDialog
        conversation={linkOpen ? conversation : null}
        onOpenChange={setLinkOpen}
      />
      {templateOpen && (
        <SendTemplateDialog conversation={conversation} onOpenChange={setTemplateOpen} />
      )}
      {conversation.contact && (
        <ScheduleMessageDialog
          open={agendarOpen}
          onOpenChange={setAgendarOpen}
          contactId={conversation.contact.id}
          conversationId={conversation.id}
        />
      )}
    </div>
  );
}
