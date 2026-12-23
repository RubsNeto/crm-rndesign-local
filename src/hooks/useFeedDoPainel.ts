import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { codigoDoPainel } from "@/lib/codigoDoPainel";

/** Enquanto o código novo não foi usado, a tela confere sozinha: ela muda quando o painel lê pela primeira vez. */
const CONFERIR_MS = 15_000;

const chave = (orgId: string | null | undefined) => ["feed-do-painel", orgId];

/**
 * O acesso do My Dashboard aos dados da empresa: null quando ninguém o ligou. O banco guarda só o
 * resumo da chave; daqui se vê o final dela e a última vez que o painel leu.
 */
export function useFeedDoPainel() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: chave(orgId),
    enabled: !!orgId,
    // Quem muda a hora da leitura é o servidor.
    refetchOnMount: "always",
    refetchInterval: (consulta) => (consulta.state.data && !consulta.state.data.last_read_at ? CONFERIR_MS : false),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subido_feed_settings").select("api_key_last4, last_read_at").eq("org_id", orgId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Gera a chave no banco e devolve o código pronto. Ele aparece uma vez: a chave de antes para de valer. */
export function useGerarCodigoDoPainel() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<string> => {
      const { data, error } = await supabase.rpc("gerar_chave_do_painel");
      if (error) throw error;
      return codigoDoPainel(data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave(orgId) }),
  });
}

export function useDesligarPainel() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("desligar_chave_do_painel");
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave(orgId) }),
  });
}
