import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";

export interface VinculosDoContato {
  negocios: number;
  /** As que ainda vão acontecer (marcadas e confirmadas). */
  reunioes: number;
  /** As mensagens que ainda não saíram. */
  mensagens: number;
}

/** O que está ligado ao contato, para dizer antes de excluir. */
export function useVinculosDoContato(contactId: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["vinculos-do-contato", orgId, contactId],
    enabled: !!orgId && !!contactId,
    // Sempre a contagem de agora: é ela que ajuda a decidir.
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    queryFn: async (): Promise<VinculosDoContato> => {
      const contar = { count: "exact", head: true } as const;
      const consultas = await Promise.all([
        supabase.from("deals").select("id", contar).eq("org_id", orgId!).eq("contact_id", contactId!),
        supabase.from("appointments").select("id", contar).eq("org_id", orgId!).eq("contact_id", contactId!)
          .in("status", ["scheduled", "confirmed"]).gte("starts_at", new Date().toISOString()),
        supabase.from("scheduled_messages").select("id", contar).eq("org_id", orgId!).eq("contact_id", contactId!)
          .eq("status", "pending"),
      ]);
      const falhou = consultas.find((c) => c.error);
      if (falhou?.error) throw falhou.error;
      const [negocios, reunioes, mensagens] = consultas.map((c) => c.count ?? 0);
      return { negocios, reunioes, mensagens };
    },
  });
}

/** "2 negócios, 1 reunião marcada e 1 mensagem agendada". Sem nada ligado, "". */
export function resumoDosVinculos({ negocios, reunioes, mensagens }: VinculosDoContato): string {
  const partes = [
    negocios > 0 ? `${negocios} ${negocios === 1 ? "negócio" : "negócios"}` : null,
    reunioes > 0 ? `${reunioes} ${reunioes === 1 ? "reunião marcada" : "reuniões marcadas"}` : null,
    mensagens > 0 ? `${mensagens} ${mensagens === 1 ? "mensagem agendada" : "mensagens agendadas"}` : null,
  ].filter((p): p is string => p !== null);
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}` : partes[0] ?? "";
}
