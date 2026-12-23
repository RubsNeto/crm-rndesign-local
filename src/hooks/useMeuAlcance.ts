import { useAuth } from "@/hooks/useAuth";
import { papelDe, type PapelDaEquipe } from "@/components/settings/usuarios/papeis";
import { useRegrasDaEquipe } from "@/hooks/useRegrasDaEquipe";

export interface MeuAlcance {
  eu: string | null;
  papel: PapelDaEquipe;
  /** Vê os clientes da empresa inteira. */
  veTudo: boolean;
  /** Vê só a própria carteira: escolher ou filtrar por responsável não faz sentido. */
  soOsMeus: boolean;
  /** Vê também os clientes que ainda não são de ninguém. */
  veSemResponsavel: boolean;
}

/**
 * O que a pessoa logada enxerga, pelas mesmas regras do banco (funções `ve_a_empresa_toda`,
 * `ve_sem_responsavel` e `sou_vendedor`). Serve só para a tela não oferecer o que não funciona:
 * quem protege os dados é o banco.
 */
export function useMeuAlcance(): MeuAlcance {
  const { user, profile, role } = useAuth();
  const { carteira, distribuicao } = useRegrasDaEquipe();
  const papel = papelDe({ role, crm_role: profile?.crm_role ?? null });
  const veTudo = papel === "admin" || papel === "diretor" || carteira === "todos";
  return {
    eu: user?.id ?? null,
    papel,
    veTudo,
    soOsMeus: !veTudo && papel === "vendedor",
    veSemResponsavel: veTudo || papel === "gerente" || distribuicao === "fila",
  };
}
