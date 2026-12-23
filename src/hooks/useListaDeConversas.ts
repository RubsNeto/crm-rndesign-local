import { useEffect, useMemo, useRef } from "react";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAoVivo } from "@/hooks/useAoVivo";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { COLUNAS_DA_CONVERSA, type Conversation, type LinhaDaConversa } from "@/hooks/useConversations";
import {
  encaixar, linhasLidas, mudarConversa, naOrdem, type PaginaDeConversas, type PaginasDeConversas,
} from "@/lib/listaDeConversas";

/** Quantas conversas a tela lê por vez; o resto vem quando a pessoa chega ao fim da lista. */
export const CONVERSAS_POR_PAGINA = 50;
/** No filtro por número: as conversas de antes das contas de canal. */
export const SEM_NUMERO = "sem";
/** Voltar para a aba lê de novo só depois disto: o tempo real não avisa de conversa que saiu da carteira. */
const RELER_NA_VOLTA_MS = 5 * 60_000;
/** Mais conversas de fora do que isto numa rajada: ler a lista de novo sai mais barato. */
const MAX_PERGUNTAS = 50;

export interface FiltroDeConversas {
  busca: string;
  /** O id da conta de canal, `SEM_NUMERO` ou `null` (todas). */
  conta: string | null;
  canal: string | null;
  /** O Modo foco: só as minhas, com quem espera por mim primeiro. */
  minhas: boolean;
}

/** A busca e os filtros são do servidor, sobre a base inteira. O id no fim desempata entre as páginas. */
function listar({ busca, conta, canal, minhas }: FiltroDeConversas) {
  const consulta = supabase
    .rpc("buscar_conversas", {
      ...(busca.trim() ? { p_busca: busca.trim() } : {}),
      ...(conta === SEM_NUMERO ? { p_sem_conta: true } : conta ? { p_conta: conta } : {}),
      ...(canal ? { p_canal: canal } : {}),
      ...(minhas ? { p_minhas: true } : {}),
    })
    .select(COLUNAS_DA_CONVERSA);
  const comEspera = minhas ? consulta.order("aguardando_desde", { ascending: false, nullsFirst: false }) : consulta;
  return comEspera.order("last_message_at", { ascending: false, nullsFirst: false }).order("id");
}

const conversasDe = (dados: unknown) => (dados ?? []) as Conversation[];

/** Esta conversa, que não está na tela, pode ser desta lista? Na dúvida, quem responde é o servidor. */
function podeCaber(linha: LinhaDaConversa, filtro: FiltroDeConversas, eu: string | undefined, dados: PaginasDeConversas): boolean {
  if (filtro.minhas && linha.assigned_to !== eu) return false;
  if (filtro.canal && linha.channel !== filtro.canal) return false;
  if (filtro.conta && linha.channel_account_id !== (filtro.conta === SEM_NUMERO ? null : filtro.conta)) return false;
  // Mais antiga que a última lida, com mais por vir: aparece quando a pessoa chegar lá.
  const lidas = linhasLidas(dados);
  const ultima = lidas[lidas.length - 1];
  const temMais = !dados.pages[dados.pages.length - 1]?.fim;
  return !(temMais && !filtro.minhas && ultima && (linha.last_message_at ?? "") < (ultima.last_message_at ?? ""));
}

/** A mudança pode tirar a conversa desta lista, ou trouxe um contato que a tela não conhece. */
const mudouDeLugar = (antes: Conversation, linha: LinhaDaConversa, filtro: FiltroDeConversas) =>
  antes.contact_id !== linha.contact_id
  || (filtro.minhas && antes.assigned_to !== linha.assigned_to)
  || (!!filtro.conta && antes.channel_account_id !== linha.channel_account_id);

const mudaAContagem = (antes: Conversation | undefined, linha: LinhaDaConversa) =>
  !antes || antes.status !== linha.status || antes.assigned_to !== linha.assigned_to
  || !antes.aguardando_desde !== !linha.aguardando_desde || antes.channel_account_id !== linha.channel_account_id;

/**
 * As conversas da tela, uma página por vez. Cada aviso do tempo real muda só a conversa dele, em
 * todas as telas que a mostram. A que chega de fora da lista é pedida ao servidor sozinha.
 */
export function useListaDeConversas(filtro: FiltroDeConversas) {
  const orgId = useOrgId();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const chave = ["conversations", orgId, "lista", filtro] as const;
  const lidaEm = useRef(0);

  const consulta = useInfiniteQuery<PaginaDeConversas, Error, InfiniteData<PaginaDeConversas, number>, readonly unknown[], number>({
    queryKey: chave,
    enabled: !!orgId,
    initialPageParam: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: () => (Date.now() - lidaEm.current > RELER_NA_VOLTA_MS ? "always" : false),
    // Enquanto a lista de um filtro novo não chega, fica a anterior, mas só da mesma empresa.
    placeholderData: (anterior, antes) => (antes?.queryKey[1] === orgId ? anterior : undefined),
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await listar(filtro)
        .range(pageParam, pageParam + CONVERSAS_POR_PAGINA - 1)
        .abortSignal(signal);
      if (error) throw error;
      lidaEm.current = Date.now();
      const linhas = conversasDe(data);
      return { linhas, fim: linhas.length < CONVERSAS_POR_PAGINA };
    },
    // Conta as que estão na tela, e não a página: a conversa que entrou no topo empurra as outras.
    getNextPageParam: (ultima, pages) => (ultima.fim ? undefined : linhasLidas({ pages, pageParams: [] }).length),
  });

  const conversas = useMemo(
    () => (consulta.data ? naOrdem(linhasLidas(consulta.data), filtro.minhas) : undefined),
    [consulta.data, filtro.minhas],
  );

  // As conversas de fora da lista que mudaram: vão juntas numa pergunta só.
  const perguntas = useRef(new Set<string>());
  const espera = useRef<{ pergunta?: number; contagem?: number }>({});
  const perguntar = (id: string) => {
    perguntas.current.add(id);
    espera.current.pergunta ??= window.setTimeout(() => void responder.current(), 300);
  };
  const responder = useRef(async () => {});
  responder.current = async () => {
    espera.current.pergunta = undefined;
    const ids = [...perguntas.current];
    perguntas.current.clear();
    if (!ids.length) return;
    if (ids.length > MAX_PERGUNTAS) return void queryClient.invalidateQueries({ queryKey: chave });
    const { data, error } = await listar(filtro).in("id", ids);
    if (error) return void queryClient.invalidateQueries({ queryKey: chave });
    // Uma leitura começou nesse meio tempo e apagaria o que se encaixasse agora.
    if (queryClient.isFetching({ queryKey: chave, exact: true })) return ids.forEach(perguntar);
    queryClient.setQueryData<PaginasDeConversas>(chave, (dados) => dados && encaixar(dados, ids, conversasDe(data)));
  };
  const recontar = () => {
    espera.current.contagem ??= window.setTimeout(() => {
      espera.current.contagem = undefined;
      void queryClient.invalidateQueries({ queryKey: ["conversations", orgId, "contagem"] });
    }, 1_500);
  };
  useEffect(() => {
    const relogios = espera.current;
    return () => {
      window.clearTimeout(relogios.pergunta);
      window.clearTimeout(relogios.contagem);
    };
  }, []);

  useAoVivo<LinhaDaConversa>({
    canal: orgId ? `conversas:${orgId}` : null,
    tabela: "conversations",
    filtro: `org_id=eq.${orgId}`,
    lendo: consulta.isFetching,
    aoMudar: (linha) => {
      const dados = queryClient.getQueryData<PaginasDeConversas>(chave);
      const antes = dados && linhasLidas(dados).find((c) => c.id === linha.id);
      const aberta = queryClient.getQueryData<Conversation | null>(["conversation", linha.id]);
      mudarConversa(queryClient, orgId, linha.id, linha);
      if (aberta && aberta.contact_id !== linha.contact_id) {
        void queryClient.invalidateQueries({ queryKey: ["conversation", linha.id] });
      }
      if (mudaAContagem(antes, linha)) recontar();
      if (dados && (antes ? mudouDeLugar(antes, linha, filtro) : podeCaber(linha, filtro, user?.id, dados))) perguntar(linha.id);
    },
    aoEntrar: async () => {
      const dados = queryClient.getQueryData<PaginasDeConversas>(chave);
      if (!dados) return;
      const ultima = naOrdem(linhasLidas(dados), false)[0]?.last_message_at;
      const { data } = await (ultima ? listar(filtro).gt("last_message_at", ultima) : listar(filtro)).limit(CONVERSAS_POR_PAGINA);
      for (const c of conversasDe(data)) perguntar(c.id);
    },
    aoVoltar: () => {
      void queryClient.invalidateQueries({ queryKey: ["conversations", orgId] });
      void queryClient.invalidateQueries({ queryKey: ["conversation"] });
    },
  });

  return {
    conversas,
    carregando: consulta.isLoading,
    erro: consulta.error,
    lendo: consulta.isFetching,
    temMais: consulta.hasNextPage && !consulta.isPlaceholderData,
    buscandoMais: consulta.isFetchingNextPage,
    falhouAMais: consulta.isFetchNextPageError,
    buscarMais: consulta.fetchNextPage,
    lerDeNovo: consulta.refetch,
  };
}

export interface ContagemDeConversas {
  /** Uma linha por número e canal. `conta` nula: conversa de antes das contas de canal. */
  porConta: { conta: string | null; canal: string; total: number; minhas: number }[];
  abertas: number;
  minhas: number;
  /** O cliente falou por último, e quem responde sou eu. */
  esperandoPorMim: number;
}

/** Quantas conversas há: o resumo do topo, o número do Modo foco e as opções do filtro. */
export function useContagemDeConversas() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["conversations", orgId, "contagem"],
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async (): Promise<ContagemDeConversas> => {
      const { data, error } = await supabase.rpc("contar_conversas");
      if (error) throw error;
      const linhas = data ?? [];
      const somar = (campo: "abertas" | "minhas" | "esperando_por_mim") => linhas.reduce((n, l) => n + Number(l[campo]), 0);
      return {
        porConta: linhas.map((l) => ({ conta: l.conta ?? null, canal: l.canal, total: Number(l.total), minhas: Number(l.minhas) })),
        abertas: somar("abertas"),
        minhas: somar("minhas"),
        esperandoPorMim: somar("esperando_por_mim"),
      };
    },
  });
}
