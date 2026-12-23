import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { reler, telasDoContato } from "@/lib/releitura";

/** Ids por pedido: eles vão no endereço, que tem tamanho limitado. */
const POR_PEDIDO = 100;
/** Linhas por gravação: essas vão no corpo, e a resposta não passa das 1.000 do PostgREST. */
const POR_GRAVACAO = 500;

/** Faz a lista em partes, uma depois da outra, e junta o que cada uma devolveu. */
async function emPartes(ids: readonly string[], tamanho: number, fazer: (parte: string[]) => Promise<string[]>): Promise<string[]> {
  const feitos: string[] = [];
  for (let i = 0; i < ids.length; i += tamanho) feitos.push(...(await fazer(ids.slice(i, i + tamanho))));
  return feitos;
}

/** Põe uma tag em vários contatos. Devolve só quem ainda não tinha: o "Desfazer" tira só desses. */
export function useMarcarComTag() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, tag }: { ids: readonly string[]; tag: string }) =>
      emPartes(ids, POR_GRAVACAO, async (parte) => {
        const { data, error } = await supabase
          .from("contact_tags")
          .upsert(parte.map((contact_id) => ({ contact_id, tag_id: tag })), { onConflict: "contact_id,tag_id", ignoreDuplicates: true })
          .select("contact_id");
        if (error) throw error;
        return (data ?? []).map((l) => l.contact_id);
      }),
    onSettled: () => reler(queryClient, [["contacts", orgId], ["contact"]]),
  });
}

/** Tira uma tag de vários contatos. */
export function useTirarTag() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, tag }: { ids: readonly string[]; tag: string }) =>
      emPartes(ids, POR_PEDIDO, async (parte) => {
        const { error } = await supabase.from("contact_tags").delete().eq("tag_id", tag).in("contact_id", parte);
        if (error) throw error;
        return parte;
      }),
    onSettled: () => reler(queryClient, [["contacts", orgId], ["contact"]]),
  });
}

/** Exclui vários contatos. Devolve os que saíram: o que um colega já tirou ou passou adiante fica de fora. */
export function useExcluirContatos() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: readonly string[]) =>
      emPartes(ids, POR_PEDIDO, async (parte) => {
        const { data, error } = await supabase.from("contacts").delete().in("id", parte).select("id");
        if (error) throw error;
        return (data ?? []).map((l) => l.id);
      }),
    // Também no erro: as partes de antes já saíram.
    onSettled: () => reler(queryClient, telasDoContato(orgId)),
  });
}
