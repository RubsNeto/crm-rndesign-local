export {
  Simbolo,
  LetrasDaMarca,
  ESTADOS_SIMBOLO,
  ROTULOS_SIMBOLO,
  ROTULO_DIGITANDO,
  desenhoDoSimbolo,
  type DesenhoSimbolo,
  type EstadoSimbolo,
  type PropsSimbolo,
} from "./Simbolo";
export { LETRAS, LUGAR_DAS_LETRAS } from "./desenho";
export {
  VooSimboloProvider,
  useVooSimbolo,
  medirSimbolo,
  esperarElemento,
  esperarRolagemParar,
  rolarAteEMedir,
  movimentoReduzido,
  DURACAO_VOO_MS,
  DURACAO_VOO_LONGO_MS,
  type PontoSimbolo,
  type ControleVoo,
  type LegendaVoo,
  type OpcoesVoo,
  type OpcoesPouso,
} from "./VooSimbolo";
