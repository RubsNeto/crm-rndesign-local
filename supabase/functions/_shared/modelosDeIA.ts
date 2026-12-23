// Os provedores de IA, as tarefas e o modelo padrão de cada um, sem Deno e sem
// import remoto: o ai.ts (que chama os provedores) lê daqui, e o vitest confere
// que a tela anuncia o mesmo modelo que o servidor usa (src/lib/chaveDaIA.test.ts).

export type ProvedorIA = "anthropic" | "openai" | "gemini" | "gateway";

// Nome do serviço no Vault (api_keys_registry.service_name) de cada chave que a
// organização pode cadastrar. A ordem aqui é a ordem de preferência.
export const SERVICOS_DE_IA = {
  anthropic: "anthropic",
  openai: "openai",
  gemini: "gemini",
} as const;

// "chat" = resposta curta para cliente, prioriza latência.
// "estruturado" = geração longa em JSON/XML, prioriza fidelidade ao formato.
// "analise" = leitura automática que devolve um JSON curto: a análise de cada
// conversa, a classificação de cada ligação e a previsão de fechamento (que
// roda ao abrir um negócio). Roda sozinha, sem ninguém clicar: o volume cresce
// com os leads, então prioriza custo. Fica separada do "estruturado" para
// subir este de modelo sem encarecer cada conversa.
// "otimizacao" = o otimizador do prompt da IA, pedido pelo assistente do CRM.
// Reescreve o prompt inteiro de uma vez e roda em segundo plano, com o painel
// mostrando o progresso: prioriza qualidade, com o modelo mais forte de cada
// provedor e mais tempo para responder (limiteComReserva).
export type TarefaIA = "chat" | "estruturado" | "analise" | "otimizacao";

// Modelos padrão por provedor e tarefa. Todos sobrescrevíveis por env para
// trocar de modelo sem redeploy de código (ver `modeloDaTarefa`, em ai.ts).
//
// ANTHROPIC: Claude Haiku 5.5 nas três tarefas. É o modelo das respostas aos
// clientes (decisão de 10/11/2026: o mais barato da linha, e o mais rápido).
// Fica também nas gerações longas porque um provedor que não é o último da
// fila tem 45 s para responder (LIMITE_COM_RESERVA_MS, em ai.ts) e a geração do
// prompt do agente faz 2 a 3 chamadas de até 8 mil tokens: um modelo mais
// lento estouraria o tempo, a reserva responderia de qualquer jeito e o pedido
// cortado ainda seria cobrado. Para subir de modelo, sem publicar, as tarefas
// do "estruturado" (prompt do agente, kit, Studio, perfil do negócio e
// diagnóstico, todas disparadas por um clique):
// AI_ANTHROPIC_MODEL_ESTRUTURADO=claude-sonnet-5-6. A "otimizacao" já usa o
// Sonnet: roda em segundo plano, e o minuto que ela leva não pesa.
//
// GATEWAY e GEMINI: Gemini 3.8 Flash. É quem já responde, no Lovable desde
// 20/10/2026 e no Google desde 01/12/2026, por quem pede a geração anterior,
// inclusive a Pro. Pedir pelo nome atual evita que a cópia de um aluno dependa
// desse desvio. Na geração do prompt, um modelo mais pesado levou o dobro do
// tempo (1 minuto no meio do começo guiado) e entregou a mesma coisa.
//
// OPENAI: a linha 4 sai do ar em 14/01/2027. No lugar entram o GPT-6 Luna, nas
// respostas e na análise, e o GPT-6.1 Terra, no que é gerado por um clique.
//
// Modelo tem data para sair do ar, e a cópia do aluno fica com o que recebeu.
// Antes de cada versão, confira as listas:
//   https://docs.lovable.dev/features/ai-deprecated-models
//   https://developers.openai.com/api/docs/deprecations
//   https://ai.google.dev/gemini-api/docs/deprecations
//   https://platform.claude.com/docs/en/about-claude/model-deprecations
export const PADRAO: Record<ProvedorIA, Record<TarefaIA, string>> = {
  gateway: { chat: "google/gemini-3.8-flash", estruturado: "google/gemini-3.8-flash", analise: "google/gemini-3.8-flash", otimizacao: "google/gemini-3.8-flash" },
  anthropic: { chat: "claude-haiku-5-5", estruturado: "claude-haiku-5-5", analise: "claude-haiku-5-5", otimizacao: "claude-sonnet-5-6" },
  openai: { chat: "gpt-6-luna", estruturado: "gpt-6.1-terra", analise: "gpt-6-luna", otimizacao: "gpt-6.1-terra" },
  gemini: { chat: "gemini-3.8-flash", estruturado: "gemini-3.8-flash", analise: "gemini-3.8-flash", otimizacao: "gemini-3.8-flash" },
};

// Quanto o modelo pensa antes de responder, onde o padrão dele não serve:
// - OpenAI no "chat": quem responde usa ferramentas (agenda, funil), e nesta API
//   o Luna só aceita ferramenta sem pensar antes.
// - "analise": é um JSON curto, lido a cada conversa. Pensar pouco custa menos e
//   não gasta o limite todo antes de sair a resposta.
// - OpenAI no "estruturado": a pessoa está esperando na tela.
const ESFORCO: Partial<Record<ProvedorIA, Partial<Record<TarefaIA, "none" | "low">>>> = {
  gateway: { analise: "low" },
  gemini: { analise: "low" },
  openai: { chat: "none", estruturado: "low", analise: "low" },
};

/**
 * O esforço que vai no pedido, ou undefined para deixar o padrão do modelo. Só
 * vale para o modelo padrão: outro, escolhido pela variável de ambiente, pode
 * não aceitar o mesmo valor.
 */
export function esforcoDaTarefa(provedor: ProvedorIA, tarefa: TarefaIA, modelo: string): string | undefined {
  return modelo === PADRAO[provedor][tarefa] ? ESFORCO[provedor]?.[tarefa] : undefined;
}

// Tempo que um provedor tem para responder quando ainda existe outro na fila.
// Sem isso, um provedor que trava (em vez de errar) consumiria o tempo todo da
// function e a reserva nunca seria tentada. O último da fila só tem limite
// quando quem chama passa um prazo final (prazoFinalMs, em ai.ts).
// A "otimizacao" escreve o prompt inteiro com o modelo forte (cerca de 1
// minuto, às vezes mais): com 45 s ela seria cortada sempre e paga duas vezes.
// Fica em 90 s porque o pedido inteiro tem um prazo total
// (PRAZO_TOTAL_DO_PEDIDO_MS, em assistente/proposta.ts), que a fila recebe
// como prazoFinalMs: ele corta também o último da fila, e a reserva só é
// tentada se ainda sobrar 1 minuto (quando o primeiro errou rápido).
const LIMITE_COM_RESERVA_MS = 45_000;
const LIMITE_COM_RESERVA_POR_TAREFA: Partial<Record<TarefaIA, number>> = { otimizacao: 90_000 };

/** Quanto um provedor que tem reserva atrás espera a resposta, nesta tarefa. */
export function limiteComReserva(tarefa: TarefaIA): number {
  return LIMITE_COM_RESERVA_POR_TAREFA[tarefa] ?? LIMITE_COM_RESERVA_MS;
}

// Os modelos da Anthropic, do Google e da OpenAI raciocinam por padrão, e o
// raciocínio conta no mesmo limite da resposta: com o limite justo, ele gastaria
// tudo antes de sair qualquer texto. Quem chama continua dizendo quanto espera
// de resposta (`maxTokens`), e o pedido leva uma folga por cima, para o
// raciocínio, em qualquer provedor. O limite é só um teto: a cobrança é pelo que sair.
// Medido em outra solução com o Gemini 3.8 Flash: com 2.048 no total, metade dos textos veio
// cortada; a partir de 4.000, nenhum em 91.
const FOLGA_MINIMA_DE_RACIOCINIO = 4096;

/** O limite de tokens enviado ao provedor: o da resposta mais a folga do raciocínio. */
export function limiteComFolga(maxTokens: number): number {
  return maxTokens + Math.max(FOLGA_MINIMA_DE_RACIOCINIO, Math.ceil(maxTokens / 2));
}
