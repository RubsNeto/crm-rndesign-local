// O que o ElevenLabs disse da chave. A errada volta com 400 ou 401 (invalid_api_key), e a certa sem
// a permissão pedida também volta com 401 (missing_permissions): só o texto separa as duas. Lá a
// chave nova nasce restrita, então quem segue pressa cai na segunda.

export interface RecusaDaChave {
  /** A chave existe: falta permissão ou plano, e não outra chave. */
  existe: boolean;
  texto: string;
}

export const PERMISSOES_DO_ELEVENLABS = "Text to Speech, Speech to Text, Voices e ElevenAgents";

const RESTRITA = `A chave do ElevenLabs é restrita. No painel do ElevenLabs, edite a chave e libere ${PERMISSOES_DO_ELEVENLABS}.`;

const MOTIVOS: [codigo: string, texto: string][] = [
  ["missing_permissions", RESTRITA],
  ["insufficient_permissions", RESTRITA],
  ["detected_unusual_activity", "O ElevenLabs bloqueou o plano gratuito desta conta. Com um plano pago, a mesma chave funciona."],
];

/** `null`: a resposta não fala da chave (deu certo, saiu do ar, passou do limite). */
export function recusaDoElevenLabs(http: number, corpo: string): RecusaDaChave | null {
  if (http >= 200 && http < 300) return null;
  const motivo = MOTIVOS.find(([codigo]) => corpo.includes(codigo));
  if (motivo) return { existe: true, texto: motivo[1] };
  if (http === 401 || http === 403 || corpo.includes("invalid_api_key")) {
    return { existe: false, texto: "A chave do ElevenLabs foi recusada. Salve uma chave válida e tente de novo." };
  }
  return null;
}
