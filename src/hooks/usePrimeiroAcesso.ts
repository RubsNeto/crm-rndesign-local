import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { instalacao } from "@/lib/instalacao";

/**
 * A cópia que ainda não tem conta: a tela de entrada vira "Crie a conta de administrador", e a primeira
 * conta que confirma o e-mail administra o CRM (criar_dono, no banco).
 *
 * Quem diz é o servidor, ao entregar a página, e por isso a tela já nasce certa. O banco só é
 * perguntado numa página de cópia nova, que pode estar aberta há horas: se alguém se cadastrou nesse
 * meio-tempo, volta a tela comum. Sem resposta, vale o que o servidor disse.
 */
export function usePrimeiroAcesso() {
  const nova = instalacao() === "nova";
  const { data } = useQuery({
    queryKey: ["primeiro-acesso"],
    enabled: nova,
    staleTime: 0,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("instancia_sem_usuarios");
      if (error) throw error;
      return data === true;
    },
  });

  return { primeiroAcesso: nova && data !== false };
}
