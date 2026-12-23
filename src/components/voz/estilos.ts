import type { Classes } from "@/components/via";
import estilos from "./Voz.module.css";

export const s = estilos as Classes<
  | "secao"
  | "topoDoBloco"
  | "tituloDoBloco"
  | "apoio"
  | "grade"
  | "linhaDeBusca"
  | "botoes"
  | "campoDeEscolha"
  | "rotulo"
  | "achados"
  | "achado"
  | "achadoTextos"
  | "achadoNumero"
  | "achadoLugar"
  | "escolhas"
  | "escolha"
  | "interruptor"
  | "fichaDaLigacao"
  | "etiquetas"
  | "resumo"
  | "transcricao"
  | "quem"
  | "celulaDupla"
  | "celulaTitulo"
  | "celulaApoio"
  | "celulaErro"
  | "link"
>;

/**
 * O gatilho do Select nos formulários da Voz: 44 no toque e, no computador, a altura, o canto
 * e a borda dos campos do kit ao lado, com texto navy.
 */
export const ESCOLHA =
  "h-11 w-full min-w-0 gap-2 rounded-[var(--via-r-controle)] border-[color:var(--via-campo-linha,var(--via-borda-campo))] bg-[color:var(--via-branco)] px-3 text-[color:var(--via-tinta)] shadow-none min-[900px]:h-[var(--via-controle-campo)]";
