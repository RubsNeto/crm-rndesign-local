import { useCallback } from "react";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { useOrgMemberNames } from "@/hooks/useOrgMembers";

/** "Ana Souza (você)", "Ana Souza" ou "Sem responsável". Quem saiu da equipe continua com o nome. */
export function useNomeDoResponsavel(): (id: string | null) => string {
  const nomes = useOrgMemberNames();
  const { eu } = useMeuAlcance();
  return useCallback(
    (id) => {
      if (!id) return "Sem responsável";
      const nome = nomes.get(id);
      // Enquanto a equipe não chega, nada: "fora da equipe" mentiria.
      if (!nome) return nomes.size ? "Fora da equipe" : "";
      return id === eu ? `${nome} (você)` : nome;
    },
    [nomes, eu],
  );
}
