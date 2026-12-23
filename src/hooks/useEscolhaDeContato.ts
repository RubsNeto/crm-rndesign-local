import { useState } from "react";
import { useBuscaDeContatos, type OpcaoDeVinculo } from "@/hooks/useBuscaDeVinculos";
import { useTextoComPausa } from "@/hooks/useTextoComPausa";
import { textoDoErro } from "@/lib/erroNaTela";

/**
 * O par "buscar contato" e "contato" dos formulários: acha por nome, e-mail, telefone ou empresa,
 * sem diferença de acento. O escolhido continua na lista quando a busca muda: sem ele, o campo
 * ficaria em branco com o contato ainda valendo.
 */
export function useEscolhaDeContato() {
  const [busca, setBusca] = useState("");
  const [contato, setContato] = useState<OpcaoDeVinculo | null>(null);
  const { data: achados = [], isLoading, error } = useBuscaDeContatos(useTextoComPausa(busca));
  const opcoes = contato && !achados.some((o) => o.id === contato.id) ? [contato, ...achados] : achados;
  return {
    busca,
    setBusca,
    contato,
    /** null (ou um id que não está na lista) tira a escolha. */
    escolher: (id: string | null) => setContato(opcoes.find((o) => o.id === id) ?? null),
    opcoes,
    carregando: isLoading,
    erro: error ? textoDoErro(error, "Não foi possível buscar os contatos. Tente de novo.") : undefined,
  };
}
