import { useMemo } from "react";
import { opcoesDeResponsavel } from "@/components/deals/negocios";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { useOrgMembers } from "@/hooks/useOrgMembers";

export interface Responsaveis {
  /** Quem a pessoa pode escolher: ela logo no começo, com "(você)", e os outros em ordem alfabética. */
  opcoes: { id: string; rotulo: string }[];
  /** A lista da equipe já chegou. */
  carregou: boolean;
  /** Escolhe quem é o responsável. O vendedor não escolhe: o que ele cria já é dele. */
  podeEscolher: boolean;
  /** Vale mostrar de quem é cada cliente: há mais gente na equipe e a pessoa vê mais que a própria carteira. */
  mostrar: boolean;
}

/** Os responsáveis que a pessoa logada pode filtrar e escolher, conforme o que ela vê da equipe. */
export function useResponsaveis(): Responsaveis {
  const { eu, veTudo, soOsMeus, veSemResponsavel } = useMeuAlcance();
  const { data: membros } = useOrgMembers();
  return useMemo(() => {
    const equipe = membros ?? [];
    const alcance = veTudo
      ? equipe
      : equipe.filter((m) => m.id === eu || (!soOsMeus && m.manager_id === eu));
    return {
      opcoes: opcoesDeResponsavel(alcance, eu),
      carregou: membros !== undefined,
      podeEscolher: !soOsMeus,
      mostrar: equipe.length > 1 && (!soOsMeus || veSemResponsavel),
    };
  }, [membros, eu, veTudo, soOsMeus, veSemResponsavel]);
}
