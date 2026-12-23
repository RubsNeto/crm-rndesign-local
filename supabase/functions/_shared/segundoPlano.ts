type Runtime = { EdgeRuntime?: { waitUntil(tarefa: Promise<unknown>): void } };

/**
 * Deixa uma tarefa terminar depois da resposta: o provedor recebe o 200 na hora
 * e o servidor segura a function até ela acabar. Fora do servidor (teste), quem
 * chama espera a tarefa. Uma falha vai para o log: a resposta já saiu.
 */
export function depoisDaResposta(tarefa: Promise<unknown>): Promise<unknown> {
  const protegida = tarefa.catch((e) => console.error("[segundo plano]", e instanceof Error ? e.message : e));
  const runtime = (globalThis as Runtime).EdgeRuntime;
  if (!runtime?.waitUntil) return protegida;
  runtime.waitUntil(protegida);
  return Promise.resolve();
}
