import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useOrgId } from "@/hooks/useOrgId";
import type { Database, Json } from "@/integrations/supabase/types";
import type { CampaignChannel, CampaignProvider } from "@/lib/campaign-channels";
import { reler } from "@/lib/releitura";
import type { VariavelDoModelo } from "@/lib/variaveisDoModelo";

export type Campaign = Database["public"]["Tables"]["campaigns"]["Row"];

export const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  draft: "Rascunho",
  scheduled: "Agendada",
  sending: "Enviando",
  paused: "Pausada",
  completed: "Concluída",
  cancelled: "Cancelada",
};

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Quem envia é o servidor, então a lista relê sozinha: a cada 5 s com uma campanha saindo e,
 * com uma agendada, logo depois da hora dela.
 */
export function quandoReler(campanhas: readonly Pick<Campaign, "status" | "scheduled_at">[] | undefined, agora = Date.now()): number | false {
  if (campanhas?.some((c) => c.status === "sending")) return 5_000;
  const horas = (campanhas ?? []).filter((c) => c.status === "scheduled" && c.scheduled_at).map((c) => Date.parse(c.scheduled_at!));
  if (horas.length === 0) return false;
  return Math.min(Math.max(Math.min(...horas) - agora + 5_000, 15_000), UM_DIA_MS);
}

export function useCampaigns() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["campaigns", orgId],
    enabled: !!orgId,
    refetchOnMount: "always",
    refetchInterval: (consulta) => quandoReler(consulta.state.data),
    queryFn: async (): Promise<Campaign[]> => {
      const { data, error } = await supabase
        .from("campaigns")
        .select("*")
        .eq("org_id", orgId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Quantas pessoas a campanha alcança. O banco conta com a mesma regra de quando ela é criada. */
export function useAudiencePreview(canal: CampaignChannel, tagId: string | null, enabled: boolean) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["audience-preview", orgId, canal, tagId],
    enabled: !!orgId && enabled,
    staleTime: 0,
    queryFn: async (): Promise<number> => {
      // Sem tag o argumento fica de fora: na contagem ele vai no endereço, e null viraria o texto "null".
      const { count, error } = await supabase.rpc(
        "publico_da_campanha", { p_canal: canal, ...(tagId ? { p_tag: tagId } : {}) }, { count: "exact", head: true },
      );
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export interface NovaCampanha {
  nome: string;
  /** Com modelo, o texto dele. */
  mensagem: string;
  canal: CampaignChannel;
  provedor: CampaignProvider;
  /** O número ou a conta por onde ela sai. */
  contaId: string;
  /** null: todos que o canal alcança. */
  tagId: string | null;
  /** null: fica como rascunho até alguém disparar. */
  quando: string | null;
  modelo: { nome: string; idioma: string } | null;
  variaveis: VariavelDoModelo[];
}

/** Cria a campanha com a lista de quem recebe, tudo de uma vez no banco. */
export function useCreateCampaign() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (nova: NovaCampanha): Promise<{ id: string; total: number }> => {
      const { data, error } = await supabase.rpc("criar_campanha", {
        p_nome: nova.nome,
        p_mensagem: nova.mensagem,
        p_canal: nova.canal,
        p_provedor: nova.provedor,
        p_conta: nova.contaId,
        p_tag: nova.tagId ?? undefined,
        p_quando: nova.quando ?? undefined,
        p_modelo: nova.modelo?.nome,
        p_idioma: nova.modelo?.idioma,
        p_variaveis: nova.variaveis as unknown as Json,
      }).single();
      if (error) throw error;
      return { id: data.campanha, total: data.total };
    },
    onSuccess: () => reler(queryClient, [["campaigns", orgId]]),
  });
}

/**
 * Uma ação na campanha. A lista relê no fim, dando certo ou errado: quem envia é o servidor, e
 * a campanha pode ter mudado de situação entre a pessoa ler a tela e clicar.
 */
function useAcaoDaCampanha(acao: (id: string) => Promise<void>) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: acao,
    onSettled: () => reler(queryClient, [["campaigns", orgId], ["resultado-da-campanha"]]),
  });
}

/** Dispara agora, ou continua a que está pausada. A function responde na hora, e o envio segue sem a tela. */
export const useSendCampaign = () =>
  useAcaoDaCampanha(async (id) => {
    const { data, error } = await supabase.functions.invoke("campaign-dispatcher", { body: { campaign_id: id } });
    if (error) throw await erroDeFunction(error, "Não foi possível disparar a campanha. Tente de novo.");
    if (data?.error) throw new Error(data.error);
  });

/** Muda a situação só se a campanha ainda está numa das esperadas. */
async function mudarSituacao(id: string, status: "paused" | "cancelled", de: string[]) {
  const { data, error } = await supabase.from("campaigns")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id).in("status", de).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Esta campanha já terminou de enviar.");
}

/** Para depois do lote que está saindo. Quem falta continua na fila. */
export const usePauseCampaign = () => useAcaoDaCampanha((id) => mudarSituacao(id, "paused", ["sending"]));

export const useCancelCampaign = () =>
  useAcaoDaCampanha((id) => mudarSituacao(id, "cancelled", ["draft", "scheduled", "sending", "paused"]));

export const useDeleteCampaign = () =>
  useAcaoDaCampanha(async (id) => {
    const { data, error } = await supabase.from("campaigns").delete().eq("id", id).neq("status", "sending").select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Esta campanha está sendo enviada. Pause antes de excluir.");
  });

export type ResultadoDaCampanha = Omit<Database["public"]["Functions"]["resultado_da_campanha"]["Returns"][number], "motivos"> & {
  /** Por que não saiu ou não chegou, do mais comum para o menos. */
  motivos: { motivo: string; quantos: number }[];
};

/** O que aconteceu com quem está na lista. Entrega, leitura e resposta seguem chegando depois do fim. */
export function useResultadoDaCampanha(campanha: Pick<Campaign, "id" | "status" | "started_at"> | null) {
  return useQuery({
    queryKey: ["resultado-da-campanha", campanha?.id],
    enabled: !!campanha?.started_at,
    refetchOnMount: "always",
    refetchInterval: campanha?.status === "sending" ? 5_000 : 15_000,
    queryFn: async (): Promise<ResultadoDaCampanha> => {
      const { data, error } = await supabase.rpc("resultado_da_campanha", { p_campanha: campanha!.id }).single();
      if (error) throw error;
      return data as unknown as ResultadoDaCampanha;
    },
  });
}
