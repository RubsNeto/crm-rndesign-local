/**
 * O Gestor de Tráfego recebe os negócios do CRM por um destino dos Webhooks, no formato padrão.
 * O endereço dele se reconhece pelo caminho, em qualquer projeto.
 */
const ENDERECO = /^https:\/\/[^/?#\s]+\/functions\/v1\/integracoes-entrada\/[^/?#\s]+\/?$/i;

export const ehGestorDeTrafego = (url: string): boolean => ENDERECO.test(url.trim());

/** O que o Gestor lê. O último leva o valor corrigido depois da venda e a campanha que chegou depois do negócio. */
export const EVENTOS_DO_GESTOR = ["deal.created", "deal.stage_changed", "deal.won", "deal.lost", "deal.updated"];

/** O que fazer quando o Gestor recusa, pelo código que ele responde (integracoes-entrada, no repositório dele). */
const RECUSAS: Record<string, string> = {
  "401": "O segredo guardado no Gestor é outro. Copie este e cole lá de novo.",
  "404": "O Gestor não reconhece este endereço. Copie de novo a URL de entrada, ligue outra vez e teste.",
  "410": "A integração está desligada no Gestor. Ligue lá e teste de novo.",
  "503": "O Gestor ainda não tem o segredo. Cole lá e teste de novo.",
};

/** A recusa do Gestor em frase, ou null quando o motivo é outro (rede, sessão). */
export function recusaDoGestor(erro: unknown): string | null {
  const texto = erro instanceof Error ? erro.message : "";
  return RECUSAS[/HTTP (\d{3})/.exec(texto)?.[1] ?? ""] ?? null;
}
