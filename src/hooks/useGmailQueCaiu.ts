import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { ACESSO_CAIU } from "@/lib/gmailQueCaiu";

/**
 * A conta do Gmail de quem está logado que o Google deixou de aceitar (INT-9), ou null. O servidor
 * desliga a conexão nessa hora (_shared/google.ts); sem isto, a tela diria só "não conectado".
 * `conectada`: com a conta funcionando não há o que ler.
 */
export function useGmailQueCaiu(conectada: boolean) {
  const orgId = useOrgId();
  return useQuery({
    // Começa pela chave da conexão: conectar ou desconectar relê as duas.
    queryKey: ["email-connection", orgId, "caiu"],
    enabled: !!orgId && !conectada,
    refetchOnMount: "always",
    queryFn: async (): Promise<string | null> => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase
        .from("email_connections")
        .select("email")
        .eq("org_id", orgId!)
        .eq("user_id", auth.user.id)
        .eq("is_active", false)
        .eq("token_expiry", ACESSO_CAIU)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0]?.email ?? null;
    },
  });
}
