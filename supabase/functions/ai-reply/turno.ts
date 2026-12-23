// A rodada da IA: o que o cliente escreveu e ainda está sem resposta, o que a IA lê e
// quanto ela espera antes de mandar. Sem banco nem rede, para o vitest testar.
import type { FerramentaIA, MensagemIA } from "../_shared/ai.ts";
import { anuncioNaFala } from "../_shared/origemDoLead.ts";

export interface MensagemDoHistorico {
  id: string;
  direction: string;
  content: string | null;
  type: string | null;
  status: string | null;
  is_from_ai: boolean | null;
  sent_at: string;
  /** O anúncio em que o cliente tocou antes de escrever. */
  anuncio?: unknown;
}

/** O que o cliente escreveu desde que começou a esperar, da mais antiga para a mais nova. */
export function semResposta(historico: MensagemDoHistorico[], aguardandoDesde: string | null): MensagemDoHistorico[] {
  if (!aguardandoDesde) return [];
  const desde = Date.parse(aguardandoDesde);
  return historico.filter((m) => m.direction === "inbound" && Date.parse(m.sent_at) >= desde);
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * A mensagem que usa uma das palavras, sem diferença de acento nem de maiúscula. Vale
 * para tudo o que está sem resposta: "quero um atendente" seguido de "por favor" é um
 * pedido só.
 */
export function comPalavra(mensagens: MensagemDoHistorico[], palavras: string[] | undefined): MensagemDoHistorico | null {
  const procuradas = (palavras ?? []).map((p) => semAcento(p).trim()).filter(Boolean);
  return mensagens.find((m) => {
    const texto = semAcento(m.content ?? "");
    return procuradas.some((p) => texto.includes(p));
  }) ?? null;
}

/** A ferramenta fez o que foi pedido? As da agenda respondem em JSON, com `ok`. */
export function deuCerto(resultado: string): boolean {
  try {
    return JSON.parse(resultado)?.ok === true;
  } catch {
    return false;
  }
}

const ARQUIVOS: Record<string, string> = { image: "uma foto", video: "um vídeo", document: "um documento", audio: "um áudio" };

function comoTexto(m: MensagemDoHistorico): string {
  const texto = m.content?.trim() ?? "";
  if (m.direction !== "inbound") return texto;
  const arquivo = ARQUIVOS[m.type ?? ""];
  const fala = texto || (arquivo ? `[O cliente mandou ${arquivo}, que você não consegue abrir.]` : "");
  return [anuncioNaFala(m.anuncio), fala].filter(Boolean).join("\n");
}

/** A conversa como a IA lê. O que falhou no envio fica de fora: o cliente não viu. */
export function conversaParaIA(historico: MensagemDoHistorico[]): MensagemIA[] {
  const mensagens = historico
    .filter((m) => m.direction === "inbound" || m.status !== "failed")
    .map((m): MensagemIA => ({ role: m.direction === "inbound" ? "user" : "assistant", content: comoTexto(m) }))
    .filter((m) => m.content);
  // A API da Anthropic exige que a primeira seja do cliente.
  if (mensagens[0]?.role !== "user") mensagens.unshift({ role: "user", content: "[Conversa em andamento.]" });
  // E a última também: o Gemini recusa a conversa que termina na nossa fala, como quando a saudação
  // automática do WhatsApp sai logo depois do "Oi" do cliente.
  if (mensagens[mensagens.length - 1].role !== "user") mensagens.push({ role: "user", content: "[O cliente ainda espera uma resposta.]" });
  return mensagens;
}

/** Bem abaixo do tempo máximo de uma function. */
const ESPERA_MAXIMA_MS = 20_000;

/** Quanto falta esperar: o tempo de quem digita e o intervalo mínimo desde a última resposta da IA. */
export function esperaAntesDeEnviar(
  { digitando, intervalo, ultimaResposta, agora }: { digitando: number; intervalo: number; ultimaResposta?: string | null; agora: number },
): number {
  const falta = ultimaResposta ? intervalo - (agora - Date.parse(ultimaResposta)) : 0;
  return Math.min(Math.max(digitando, falta, 0), ESPERA_MAXIMA_MS);
}

/**
 * Sem isto a IA dizia "vou chamar uma pessoa" e ninguém era chamado: só as palavras
 * cadastradas transferiam. `insatisfeito` é o interruptor da tela de IA.
 */
export const ferramentaDaEquipe = (insatisfeito: boolean): FerramentaIA => ({
  name: "passar_para_a_equipe",
  description: `Passa a conversa para uma pessoa da equipe. Use quando o cliente pedir para falar com uma pessoa${
    insatisfeito ? ", reclamar ou mostrar que está irritado ou insatisfeito" : ""
  }. Depois dela, a sua mensagem é a última da conversa.`,
  parameters: {
    type: "object",
    properties: { motivo: { type: "string", description: "Por que a conversa vai para a equipe, em uma frase" } },
    required: ["motivo"],
  },
});

export const INSTRUCAO_DA_EQUIPE =
  "\nNunca diga que vai chamar, transferir ou passar para uma pessoa sem usar a ferramenta passar_para_a_equipe.";
