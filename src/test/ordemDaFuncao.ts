type Passo = [string, ...unknown[]];

/**
 * Numa função do banco (`rpc`), a API só ordena por coluna que está no `select`. Fora dele, responde
 * "column does not exist", e nenhuma simulação mostra isso. Devolve as colunas da ordem que faltam.
 */
export function ordemForaDoSelect(passos: Passo[]): string[] {
  const pedido = String(passos.find(([metodo]) => metodo === "select")?.[1] ?? "*");
  let nivel = 0;
  const colunas = [...pedido].reduce((partes, letra) => {
    if (letra === "(") nivel++;
    if (letra === ")") nivel--;
    if (letra === "," && nivel === 0) partes.push("");
    else partes[partes.length - 1] += letra;
    return partes;
  }, [""]).map((c) => c.trim());
  if (colunas.includes("*")) return [];
  return passos.filter(([metodo]) => metodo === "order").map(([, coluna]) => String(coluna)).filter((c) => !colunas.includes(c));
}
