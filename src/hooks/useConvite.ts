import { useQuery } from "@tanstack/react-query";
import { lerConviteDoServidor } from "@/lib/convite";

/** O convite do link, lido antes de a pessoa ter conta. Sem resposta do servidor, a tela segue sem os dados dele. */
export function useConvite(id: string | null) {
  return useQuery({
    queryKey: ["convite", id],
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
    retry: 1,
    queryFn: () => lerConviteDoServidor(id!),
  });
}
