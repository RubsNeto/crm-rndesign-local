import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import type { CrmRole } from "@/types/auth";

export interface OrgMember {
  id: string;
  full_name: string;
  email: string | null;
  crm_role: CrmRole | null;
  manager_id: string | null;
  /** Ativo e aprovado: pode receber clientes, negócios e conversas. */
  ativo: boolean;
}

/** Todo mundo que já passou pela equipe, inclusive quem saiu (o nome continua nos registros). */
function useEquipeInteira() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["org-members", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<OrgMember[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, crm_role, manager_id, is_active, is_approved")
        .eq("org_id", orgId!)
        .order("full_name");
      if (error) throw error;
      return (data ?? []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        crm_role: p.crm_role as CrmRole | null,
        manager_id: p.manager_id,
        ativo: p.is_active === true && p.is_approved === true,
      }));
    },
  });
}

/**
 * Quem pode ser responsável por um registro: a equipe ativa.
 *
 * `owner_id` aponta para auth.users, não para profiles — o PostgREST não consegue
 * embutir o nome numa só query. Buscamos os profiles à parte e resolvemos o nome
 * pelo id no cliente.
 */
export function useOrgMembers() {
  const consulta = useEquipeInteira();
  const data = useMemo(() => consulta.data?.filter((m) => m.ativo), [consulta.data]);
  return { data, isLoading: consulta.isLoading, isError: consulta.isError };
}

/** Mapa id → nome, para mostrar o responsável de cada linha sem uma consulta por linha. Inclui quem já saiu. */
export function useOrgMemberNames(): Map<string, string> {
  const { data } = useEquipeInteira();
  return useMemo(() => new Map((data ?? []).map((m) => [m.id, m.full_name])), [data]);
}
