import { useOrganization } from "@/hooks/useSetup";

/** O que cada vendedor vê: só os clientes dele ou os de toda a empresa. */
export type CarteiraDosVendedores = "propria" | "todos";
/** Para onde vai o cliente novo que chega sem responsável. */
export type DistribuicaoDeLeads = "fila" | "gestor" | "rodizio";

export interface RegrasDaEquipe {
  carteira: CarteiraDosVendedores;
  distribuicao: DistribuicaoDeLeads;
}

/** As regras da empresa (Configurações › Usuários › Regras da equipe). Quem as aplica é o banco. */
export function useRegrasDaEquipe(): RegrasDaEquipe & { carregando: boolean } {
  const { data, isLoading } = useOrganization();
  return {
    carteira: data?.carteira_dos_vendedores === "todos" ? "todos" : "propria",
    distribuicao:
      data?.distribuicao_leads === "gestor" || data?.distribuicao_leads === "rodizio" ? data.distribuicao_leads : "fila",
    carregando: isLoading,
  };
}
