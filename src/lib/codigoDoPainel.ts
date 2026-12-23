import { enderecoDaFunction } from "@/lib/enderecoDaFunction";

/**
 * O que a pessoa copia aqui e cola no My Dashboard: "subido1." e, em base64url, o endereço de leitura
 * e a chave. O prefixo é o mesmo nas duas marcas: faz parte do protocolo, e o painel confere.
 */
export function codigoDoPainel(chave: string, endereco: string = enderecoDaFunction("subido-feed")): string {
  const base64 = btoa(JSON.stringify({ u: endereco, k: chave }));
  return `subido1.${base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}
