import { useEffect, useState } from "react";

/** Espera entre a última tecla e a busca no servidor. */
export const PAUSA_DA_BUSCA_MS = 250;

/** O texto depois de uma pausa na digitação: uma busca por pausa, não uma por tecla. Limpar vale na hora. */
export function useTextoComPausa(texto: string, ms = PAUSA_DA_BUSCA_MS): string {
  const [parado, setParado] = useState(texto);
  useEffect(() => {
    const espera = window.setTimeout(() => setParado(texto), ms);
    return () => window.clearTimeout(espera);
  }, [texto, ms]);
  return texto === "" ? "" : parado;
}
