// Núcleo da validate-api-key, sem nada do Deno (o vitest testa em
// src/lib/validateApiKey.test.ts).
//
// A chave testada é a que o sistema usa: a da org, pela RPC get_org_api_key
// (edge-b 3). Ler pelo user_id de quem chama dava "inválida" para quem não
// guardou a chave e "válida" para a chave já removida.

import type { ConferenciaDaChave } from "../_shared/chaveAnthropic.ts";
import { recusaDoElevenLabs } from "../_shared/chaveElevenLabs.ts";

/** A chave pronta para testar, ou null quando não há chave (vazia, nula ou apagada pela delete-api-key). */
export function chaveConfigurada(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const chave = valor.trim();
  if (!chave) return null;
  // A delete-api-key sobrescreve o segredo com {"apagada":true}.
  if (chave.startsWith("{")) {
    try {
      const lido = JSON.parse(chave) as { apagada?: unknown } | null;
      if (lido && typeof lido === "object" && lido.apagada === true) return null;
    } catch {
      // Não é JSON: é a própria chave.
    }
  }
  return chave;
}

// ── Resposta do "Testar" ────────────────────────────────────────────────────

/** `error` é "sem veredito": a tela mostra o aviso e deixa a situação da chave como estava. */
export interface RespostaDoTeste {
  status: "valid" | "invalid" | "error";
  aviso?: string;
}

/** Guardar uma chave não prova que ela funciona: antes, qualquer texto dava "Chave válida" (INT-8). */
export const SEM_TESTE: RespostaDoTeste = {
  status: "error",
  aviso: "Não dá para testar este serviço aqui. A chave está guardada.",
};

/** `http` nulo: a ElevenLabs não respondeu. Só a recusa dela é veredito; fora do ar ou no limite, não. */
export function respostaDaElevenLabs(http: number | null, corpo = ""): RespostaDoTeste {
  if (http !== null && http >= 200 && http < 300) return { status: "valid" };
  const recusa = http === null ? null : recusaDoElevenLabs(http, corpo);
  // A chave vale, e o texto diz o que liberar no painel de lá.
  if (recusa) return recusa.existe ? { status: "valid", aviso: recusa.texto } : { status: "invalid" };
  return { status: "error", aviso: "Não deu para conferir a chave com a ElevenLabs agora. Tente de novo em alguns instantes." };
}

/** Quando não deu para falar com a Anthropic (sem o "A chave não foi guardada.": aqui nada se guarda). */
export const MSG_TESTE_INDISPONIVEL =
  "Não deu para conferir a chave com a Anthropic agora. Tente de novo em alguns instantes.";

/**
 * Quando a Anthropic aceitou a chave mas o pedido de teste não passou por
 * outro motivo. O aviso da hora de guardar manda testar na lista de chaves, e
 * é de lá que a pessoa está testando: aqui o texto é outro.
 */
export const MSG_TESTE_NAO_CONFERIDA =
  "A Anthropic aceitou a chave, mas não deu para confirmar que ela responde. Tente de novo mais tarde.";

/** Traduz a conferência para o { status, aviso? } que a lista de chaves lê. */
export function respostaDaConferencia(c: ConferenciaDaChave): RespostaDoTeste {
  switch (c.situacao) {
    case "ok": return { status: "valid" };
    case "recusada": return { status: "invalid" };
    case "indisponivel": return { status: "error", aviso: MSG_TESTE_INDISPONIVEL };
    case "nao_conferida": return { status: "valid", aviso: MSG_TESTE_NAO_CONFERIDA };
    // Sem crédito, sem acesso ao modelo, no limite: a chave vale, e o texto diz o que resolver.
    default: return { status: "valid", aviso: c.texto };
  }
}
