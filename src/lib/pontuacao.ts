/**
 * A pontuação dos contatos (_interno/docs/spec-ux-analises.md): o nome na tela é sempre
 * "Pontuação", e o número vem em pontos.
 */

/** O valor do parâmetro `ordem` de Contatos que põe a maior pontuação primeiro. */
export const ORDEM_POR_PONTUACAO = "pontuacao";

/** Contatos na ordem da pontuação: aonde leva o endereço antigo /lead-scoring. */
export const CAMINHO_DOS_CONTATOS_POR_PONTUACAO = `/contacts?ordem=${ORDEM_POR_PONTUACAO}`;

/** As regras da pontuação, em Configurações › Vendas. */
export const CAMINHO_DAS_REGRAS_DA_PONTUACAO = "/settings/pontuacao";

/**
 * Os eventos que dão ponto. As functions chamam `apply_lead_score` na mensagem, na conversa nova e
 * na qualificação da IA; nos outros, quem soma é o banco, por gatilho (`pontuar_contato`). Um teste
 * lê os dois e falha se a lista deixar de bater com eles.
 */
export type EventoQuePontua =
  | "message_received" | "conversation_started" | "form_submitted" | "deal_created" | "meeting_booked" | "ai_qualified";

export interface DefinicaoDoEvento {
  value: EventoQuePontua;
  label: string;
  /** A regra pode valer para um canal só. Os eventos sem canal valem sempre para todos. */
  temCanal: boolean;
}

export const EVENTOS_QUE_PONTUAM: readonly DefinicaoDoEvento[] = [
  { value: "message_received", label: "Mensagem recebida", temCanal: true },
  { value: "conversation_started", label: "Conversa nova", temCanal: true },
  { value: "form_submitted", label: "Formulário enviado", temCanal: false },
  { value: "deal_created", label: "Negócio criado", temCanal: false },
  { value: "meeting_booked", label: "Reunião marcada", temCanal: false },
  { value: "ai_qualified", label: "A IA qualificou o contato", temCanal: false },
];

/**
 * Eventos que o CRM já ofereceu e que nada dispara. A regra gravada com um deles aparece com
 * "Ainda não pontua", para a empresa trocar o evento ou excluir a regra.
 */
export const EVENTOS_QUE_NAO_PONTUAM: Readonly<Record<string, string>> = {
  email_opened: "E-mail aberto",
  email_clicked: "Link de e-mail clicado",
  whatsapp_replied: "Respondeu no WhatsApp",
};

export function eventoPontua(tipo: string): tipo is EventoQuePontua {
  return EVENTOS_QUE_PONTUAM.some((e) => e.value === tipo);
}

/** O nome do evento na tela. Um tipo que nenhuma lista conhece vira "Outro evento". */
export function rotuloDoEvento(tipo: string): string {
  const pontua = EVENTOS_QUE_PONTUAM.find((e) => e.value === tipo);
  if (pontua) return pontua.label;
  // hasOwnProperty: "constructor" e companhia não podem virar rótulo.
  if (Object.prototype.hasOwnProperty.call(EVENTOS_QUE_NAO_PONTUAM, tipo)) return EVENTOS_QUE_NAO_PONTUAM[tipo];
  return "Outro evento";
}

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

/** "82 pontos", "1 ponto", "-1 ponto", "0 pontos", "1.250 pontos". */
export function pontosPorExtenso(n: number): string {
  return `${inteiro.format(n)} ${Math.abs(n) === 1 ? "ponto" : "pontos"}`;
}

/** A variação de um evento do histórico: "+10", "-5", "0". */
export function variacaoDePontos(n: number): string {
  return n > 0 ? `+${inteiro.format(n)}` : inteiro.format(n);
}

/** O código de um evento, como "message_received": é o que o banco grava quando ninguém manda o motivo. */
const CODIGO_DO_EVENTO = /^[a-z]+(?:_[a-z]+)+$/;

/**
 * O motivo do histórico como a tela mostra. O código do evento vira o nome dele. A function da IA
 * grava "IA qualificou na conversa (score 82)", e o número da IA não se chama "score" na tela
 * (decisão 3 da spec). As linhas ficam no banco como estão: a troca é só na leitura.
 */
export function motivoNaTela(motivo: string): string {
  const codigo = motivo.trim();
  if (CODIGO_DO_EVENTO.test(codigo)) return rotuloDoEvento(codigo);
  const ia = /^IA qualificou na conversa \(score (\d+)\)$/i.exec(codigo);
  if (ia) return `A IA qualificou o contato na conversa (${ia[1]} de 100)`;
  return motivo.replace(/\(score (\d+)\)/gi, "($1 de 100)");
}
