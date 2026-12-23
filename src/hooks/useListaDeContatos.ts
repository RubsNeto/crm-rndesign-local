import { useMemo } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import {
  CONTACT_STATUS_LABEL, SELECT_DO_CONTATO, useContatosAoVivo, type Contact, type ContactStatus,
} from "@/hooks/useContacts";
import { todasAsLinhas } from "@/lib/paginas";
import { ORDEM_POR_PONTUACAO } from "@/lib/pontuacao";
import { reler, telasDoContato } from "@/lib/releitura";

/** Quantos contatos a tela lê por vez; o resto vem quando a pessoa chega ao fim da lista. */
export const CONTATOS_POR_PAGINA = 100;
/** No filtro de responsável: os clientes que ainda não são de ninguém. */
export const SEM_RESPONSAVEL = "sem";

export interface FiltroDeContatos {
  busca: string;
  status: ContactStatus | null;
  /** O id da pessoa, `SEM_RESPONSAVEL` ou `null` (todos). */
  responsavel: string | null;
  ordem: "recentes" | typeof ORDEM_POR_PONTUACAO;
}

function argumentosDoResponsavel(responsavel: string | null) {
  if (responsavel === SEM_RESPONSAVEL) return { p_sem_responsavel: true };
  return responsavel ? { p_responsavel: responsavel } : {};
}

function filtrar(filtro: FiltroDeContatos, colunas: string) {
  return supabase
    .rpc("buscar_contatos", {
      ...(filtro.busca.trim() ? { p_busca: filtro.busca.trim() } : {}),
      ...(filtro.status ? { p_status: filtro.status } : {}),
      ...argumentosDoResponsavel(filtro.responsavel),
    })
    .select(colunas);
}

/** A lista na ordem da tela. O id no fim desempata: sem ele, uma página repetiria ou pularia contatos. */
function listar(filtro: FiltroDeContatos) {
  const consulta = filtrar(filtro, SELECT_DO_CONTATO);
  return filtro.ordem === ORDEM_POR_PONTUACAO
    ? consulta.order("lead_score", { ascending: false }).order("first_name").order("last_name").order("id")
    : consulta.order("created_at", { ascending: false }).order("id");
}

/**
 * Os contatos da tela, com a busca e os filtros feitos no servidor sobre a base inteira. Enquanto
 * a lista de um filtro novo não chega, fica a anterior, mas só da mesma empresa.
 */
export function useListaDeContatos(filtro: FiltroDeContatos) {
  const orgId = useOrgId();
  useContatosAoVivo();
  const consulta = useInfiniteQuery<Contact[], Error, InfiniteData<Contact[], number>, readonly unknown[], number>({
    queryKey: ["contacts", orgId, "lista", filtro],
    enabled: !!orgId,
    initialPageParam: 0,
    placeholderData: (anterior, antes) => (antes?.queryKey[1] === orgId ? anterior : undefined),
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await listar(filtro)
        .range(pageParam, pageParam + CONTATOS_POR_PAGINA - 1)
        .abortSignal(signal);
      if (error) throw error;
      return (data ?? []) as unknown as Contact[];
    },
    getNextPageParam: (ultima, _todas, de) =>
      ultima.length < CONTATOS_POR_PAGINA ? undefined : de + CONTATOS_POR_PAGINA,
  });

  // Contato que chega entre uma página e outra empurra os demais: o repetido aparece uma vez só.
  const contatos = useMemo(() => {
    if (!consulta.data) return undefined;
    const vistos = new Set<string>();
    return consulta.data.pages.flat().filter((c) => !vistos.has(c.id) && vistos.add(c.id));
  }, [consulta.data]);

  return { ...consulta, contatos };
}

export type ContagemDeContatos = Record<ContactStatus, number> & { total: number };

/** Quantos contatos há em cada status. Só o responsável filtra: a busca não muda os números do seletor. */
export function useContagemDeContatos(responsavel: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["contacts", orgId, "contagem", responsavel],
    enabled: !!orgId,
    placeholderData: (anterior: ContagemDeContatos | undefined, antes) =>
      antes?.queryKey[1] === orgId ? anterior : undefined,
    queryFn: async (): Promise<ContagemDeContatos> => {
      const { data, error } = await supabase.rpc("contar_contatos", argumentosDoResponsavel(responsavel));
      if (error) throw error;
      const contagem = {
        ...(Object.fromEntries(Object.keys(CONTACT_STATUS_LABEL).map((s) => [s, 0])) as Record<ContactStatus, number>),
        total: 0,
      };
      for (const { status, total } of data ?? []) {
        contagem[status] = Number(total);
        contagem.total += Number(total);
      }
      return contagem;
    },
  });
}

/** Todos os contatos do filtro, além dos que já estão na tela: para exportar a lista. */
export function lerListaInteira(filtro: FiltroDeContatos): Promise<Contact[]> {
  return todasAsLinhas<Contact>((de, ate) =>
    listar(filtro).range(de, ate) as unknown as PromiseLike<{ data: Contact[] | null; error: { message: string } | null }>);
}

/** Só os ids do filtro, também dos que ainda não rolaram: para marcar todos e para passar a lista inteira. */
export async function lerIdsDaLista(filtro: FiltroDeContatos): Promise<string[]> {
  const linhas = await todasAsLinhas<{ id: string }>((de, ate) =>
    filtrar(filtro, "id").order("id").range(de, ate) as unknown as PromiseLike<{ data: { id: string }[] | null; error: { message: string } | null }>);
  return linhas.map((l) => l.id);
}

/** Os ids do filtro para a janela de passar clientes, lidos quando ela abre. */
export function useIdsDaLista(filtro: FiltroDeContatos, ligado: boolean) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["contacts", orgId, "ids", filtro],
    enabled: !!orgId && ligado,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: () => lerIdsDaLista(filtro),
  });
}

/** Passa vários clientes para outra pessoa (ou para ninguém) com o que está em aberto. Devolve quantos foram. */
export function usePassarContatos() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, para }: { ids: string[]; para: string | null }): Promise<number> => {
      const { data, error } = await supabase.rpc("passar_contatos", { p_contatos: ids, p_para: para as string });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: () => reler(queryClient, telasDoContato(orgId)),
  });
}

/** Fica com um cliente que ainda não é de ninguém. Se outra pessoa chegou antes, avisa. */
export function useFicarComOContato() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ contato, eu }: { contato: string; eu: string }) => {
      const { data, error } = await supabase
        .from("contacts")
        .update({ owner_id: eu, updated_at: new Date().toISOString() })
        .eq("id", contato)
        .is("owner_id", null)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Outra pessoa já ficou com este cliente.");
    },
    onSettled: (_data, _erro, { contato }) => reler(queryClient, telasDoContato(orgId, contato)),
  });
}
