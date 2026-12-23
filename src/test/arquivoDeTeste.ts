/**
 * Um CSV como o Excel do Windows em português salva em "CSV (separado por vírgulas)": em
 * Windows-1252, um byte por letra. Nas letras do português, o byte é o próprio código da letra.
 */
export function csvDoExcel(nome: string, texto: string): File {
  return new File([Uint8Array.from(texto, (letra) => letra.charCodeAt(0))], nome, { type: "text/csv" });
}
