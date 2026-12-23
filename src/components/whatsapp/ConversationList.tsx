import { useMemo, useState } from "react";
import { ListFilter, MessageCircle } from "lucide-react";
import { Botao, EstadoVazio, iniciais, type Classes } from "@/components/via";
import { ErrorState } from "@/components/ErrorState";
import { BuscaDaLista } from "@/components/listas/BuscaDaLista";
import { FimDaLista } from "@/components/listas/FimDaLista";
import { FILTRO, ICONE_DO_FILTRO } from "@/components/listas/filtros";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { WhatsAppStatusBadge } from "@/components/whatsapp/WhatsAppStatusBadge";
import { ChannelBadge, channelMeta } from "@/components/whatsapp/ChannelBadge";
import { SlaBadge } from "@/components/whatsapp/SlaBadge";
import { rotuloDaConta, type ContaDeCanal } from "@/hooks/useChannelAccounts";
import { SEM_NUMERO, useContagemDeConversas, useListaDeConversas } from "@/hooks/useListaDeConversas";
import { useSlaConfig } from "@/hooks/useSla";
import { useTextoComPausa } from "@/hooks/useTextoComPausa";
import { quandoNaLista } from "@/lib/format";
import { diaDeBrasilia } from "@/lib/painel";
import { avatarAindaValido } from "@/lib/avatar";
import { conversationName } from "@/lib/nomeDaConversa";
import { alvoDaConversa } from "@/lib/assistente/roteiro";
import estilos from "./Conversas.module.css";

const s = estilos as Classes<"item">;

const TODOS = "__all__";

interface Opcao {
  valor: string;
  label: string;
}

interface Props {
  /** Contas de canal da org: com mais de uma, o filtro é por número. */
  contas?: ContaDeCanal[];
  selectedId: string | null;
  onSelect: (conversaId: string) => void;
  /** Só as conversas da pessoa, com quem espera resposta primeiro. */
  modoFoco?: boolean;
}

/** A lista das conversas. A busca e os filtros são do servidor, sobre a base inteira, uma página por vez. */
export function ConversationList({ contas = [], selectedId, onSelect, modoFoco = false }: Props) {
  const [search, setSearch] = useState("");
  const [filtro, setFiltro] = useState<string>(TODOS);
  const busca = useTextoComPausa(search);
  const { data: slaConfig } = useSlaConfig();
  const { data: contagem } = useContagemDeConversas();

  /**
   * O filtro: com mais de uma conta, por NÚMERO (é o que separa "comercial" de "suporte"
   * quando os dois são WhatsApp); senão, por canal. Só aparece com mais de uma opção.
   */
  const porConta = contas.length > 1;
  const opcoes = useMemo<Opcao[]>(() => {
    const comConversa = (contagem?.porConta ?? []).filter((c) => (modoFoco ? c.minhas : c.total) > 0);
    if (!porConta) {
      return [...new Set(comConversa.map((c) => c.canal))].map((canal) => ({ valor: canal, label: channelMeta(canal).label }));
    }
    const usadas = new Set(comConversa.map((c) => c.conta));
    const lista: Opcao[] = contas
      .filter((conta) => usadas.has(conta.id))
      .map((conta) => ({ valor: conta.id, label: rotuloDaConta(conta) }));
    if (usadas.has(null)) lista.push({ valor: SEM_NUMERO, label: "Sem número" });
    return lista;
  }, [contagem, contas, porConta, modoFoco]);

  // A escolha que sumiu das opções (o Modo foco tirou as conversas daquele número) volta a "todos".
  const filtroValido = opcoes.some((o) => o.valor === filtro) ? filtro : TODOS;
  const escolhido = filtroValido === TODOS ? null : filtroValido;

  const { conversas, erro, temMais, buscandoMais, falhouAMais, buscarMais, lerDeNovo, lendo } = useListaDeConversas({
    busca, conta: porConta ? escolhido : null, canal: porConta ? null : escolhido, minhas: modoFoco,
  });

  const limparFiltros = () => {
    setSearch("");
    setFiltro(TODOS);
  };

  const hoje = diaDeBrasilia(new Date());
  const icone = <MessageCircle size={20} strokeWidth={1.5} aria-hidden="true" />;

  const vazio =
    busca || escolhido ? (
      <EstadoVazio
        compacto
        nivelTitulo={3}
        oQueFalta="Nenhuma conversa encontrada"
        porQueImporta="Limpe os filtros para ver todas as conversas."
        acao={null}
        filtrado={{
          texto: busca ? "Nenhuma conversa com esta busca" : "Nenhuma conversa com este filtro",
          aoLimpar: (
            <Botao variante="contorno" tamanho="compacto" onClick={limparFiltros}>
              Limpar filtros
            </Botao>
          ),
        }}
      />
    ) : modoFoco ? (
      <EstadoVazio
        compacto
        nivelTitulo={3}
        icone={icone}
        oQueFalta="Nenhuma conversa sua"
        porQueImporta="O Modo foco mostra só as conversas atribuídas a você. Desligue para ver as da equipe."
        acao={null}
      />
    ) : (
      <EstadoVazio
        compacto
        nivelTitulo={3}
        icone={icone}
        oQueFalta="Nenhuma conversa ainda"
        porQueImporta="As conversas aparecem aqui quando alguém manda mensagem para um dos seus números."
        acao={null}
      />
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* No computador a busca do kit tem 22rem, mais que a coluna: aqui ela ocupa a coluna. */}
      <div
        className="shrink-0 space-y-2 border-b p-3 [&>div:first-child]:w-full"
        style={{ borderColor: "var(--via-linha)" }}
      >
        <BuscaDaLista
          id="conversas-busca"
          rotulo="Buscar conversas"
          placeholder="Nome, telefone ou mensagem"
          valor={search}
          aoMudar={setSearch}
          testId="conversas-busca"
        />

        {opcoes.length > 1 && (
          <Select value={filtroValido} onValueChange={setFiltro}>
            {/* aria-label porque o combobox do Radix não tira nome do valor (axe: button-name). */}
            <SelectTrigger
              // Na largura toda da coluna, o valor fica à esquerda, junto do ícone (não no meio).
              className={`${FILTRO} sm:w-full [&>span]:flex-1 [&>span]:text-left`}
              aria-label={porConta ? "Filtrar por número" : "Filtrar por canal"}
              data-testid="conversas-filtro"
            >
              <ListFilter className={ICONE_DO_FILTRO} strokeWidth={1.75} aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>{porConta ? "Todos os números" : "Todos os canais"}</SelectItem>
              {opcoes.map((opcao) => (
                <SelectItem key={opcao.valor} value={opcao.valor}>{opcao.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="via-scroll min-h-0 flex-1">
        {!conversas ? (
          erro ? (
            <div className="p-3">
              <ErrorState
                title="Não foi possível carregar as conversas"
                error={erro}
                action={
                  <Botao variante="contorno" tamanho="compacto" carregando={lendo} onClick={() => void lerDeNovo()}>
                    Tentar de novo
                  </Botao>
                }
              />
            </div>
          ) : (
            <div className="space-y-2 p-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          )
        ) : conversas.length === 0 ? (
          <div className="p-3" data-testid="conversas-vazio">{vazio}</div>
        ) : (
          <>
          <ul data-via-mask>
            {conversas.map((conversation) => {
              const name = conversationName(conversation);
              const active = conversation.id === selectedId;
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    // Alvo do cursor da assistente: ele abre a conversa do caso.
                    data-assistente-alvo={alvoDaConversa(conversation.id)}
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelect(conversation.id)}
                    className={s.item}
                  >
                    <span className="relative shrink-0">
                      {/* A foto vem do perfil do WhatsApp e pode faltar (contato
                          sem foto, ou URL do CDN já vencida). As iniciais são o
                          estado normal do avatar, não um fallback de erro: por
                          isso ficam por baixo, e a imagem só cobre quando carrega. */}
                      <span
                        className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-xs font-medium"
                        style={{ background: "var(--via-navy)", color: "var(--via-white)" }}
                      >
                        {iniciais(name)}
                        {avatarAindaValido(conversation.contact?.avatar_url) && (
                          <img
                            src={conversation.contact!.avatar_url!}
                            alt=""
                            aria-hidden
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={(e) => {
                              // URL vencida: some com a imagem e deixa as iniciais.
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        )}
                      </span>
                    </span>
                    {/* Só span dentro do botão: div e p ali não são HTML válido. */}
                    <span className="block min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium" style={{ color: "var(--via-tinta)" }}>
                          {name}
                        </span>
                        {conversation.last_message_at && (
                          <time
                            className="shrink-0 text-xs tabular-nums"
                            style={{ color: "var(--via-tinta-3)" }}
                            dateTime={conversation.last_message_at}
                          >
                            {quandoNaLista(conversation.last_message_at, hoje)}
                          </time>
                        )}
                      </span>
                      <span className="block truncate text-sm" style={{ color: "var(--via-tinta-2)" }}>
                        {conversation.last_message_preview ?? "Sem mensagens"}
                      </span>
                      {/* O canal fica na linha do status: no canto do avatar ele cobria as iniciais. */}
                      <span className="mt-1 flex min-w-0 items-center gap-2">
                        <ChannelBadge channel={conversation.channel} className="shrink-0" />
                        <WhatsAppStatusBadge status={conversation.status} />
                        <SlaBadge conversation={conversation} config={slaConfig} />
                        {conversation.unread_count > 0 && (
                          <span
                            className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-medium"
                            style={{ background: "var(--via-success)", color: "var(--via-white)" }}
                          >
                            {conversation.unread_count}
                            <span className="sr-only">
                              {conversation.unread_count === 1 ? " não lida" : " não lidas"}
                            </span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="pb-5">
            <FimDaLista temMais={temMais} carregando={buscandoMais} falhou={falhouAMais} aoPedir={() => void buscarMais()} />
          </div>
          </>
        )}
      </div>
    </div>
  );
}
