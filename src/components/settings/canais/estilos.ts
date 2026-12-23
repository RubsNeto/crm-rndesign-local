// As classes da tela de Canais e as listas que mais de uma parte usa.
import type { Classes, OpcaoComDica } from "@/components/via";
import type { DistributionMode } from "@/hooks/useWhatsAppConfig";
import estilos from "./Canais.module.css";

export const s = estilos as Classes<
  | "pilha" | "seletor" | "lista" | "subtitulo" | "linha" | "icone" | "textos" | "nome" | "detalhe" | "marcas" | "regras"
  | "acoes" | "controles" | "escolha" | "rotulo" | "interruptor"
  | "regra" | "regraCanal" | "novaRegra" | "botoes" | "nota" | "link"
>;

/** Os canais do Zernio em que dá para conversar, na ordem da tela. YouTube e Threads não têm mensagem direta. */
export const CANAIS_DO_ZERNIO = ["whatsapp", "instagram", "facebook", "telegram", "twitter", "tiktok", "reddit", "bluesky"];

/** O que a tela oferece. O banco ainda aceita `ai_directed`, que nunca escolheu ninguém: vale como fila aberta. */
export type ModoNaTela = Exclude<DistributionMode, "ai_directed">;

export const modoNaTela = (modo: DistributionMode | null | undefined): ModoNaTela =>
  modo === "round_robin" ? "round_robin" : "open_queue";

/**
 * Os modos de distribuição, com o nome que a tela mostra e a explicação. O valor
 * gravado não muda; "Rodízio" é o round_robin do banco.
 */
export const MODOS_DE_DISTRIBUICAO: readonly OpcaoComDica<ModoNaTela>[] = [
  { valor: "open_queue", rotulo: "Fila aberta", dica: "Qualquer atendente disponível pode assumir a conversa." },
  { valor: "round_robin", rotulo: "Rodízio", dica: "A conversa vai para o atendente com menos conversas abertas." },
];
