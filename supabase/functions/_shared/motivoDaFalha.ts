// Por que uma mensagem não saiu ou não chegou, em português e com o que fazer. É o
// texto que aparece na conversa, embaixo da mensagem. Decide pelo código do erro,
// nunca pelo texto dele, que muda.
import { no } from "./mensagemDaConversa.ts";

const RECONECTAR = "Um administrador precisa reconectar em Configurações > Canais.";
const CONFERIR_ANTES = "Veja se ela chegou ao cliente antes de enviar de novo.";
const ESPERE = "Espere um pouco e tente de novo.";

export const CANAL_DESLIGADO = "O canal desta conversa está desligado ou foi removido. Veja em Configurações > Canais.";

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** `quem` com o artigo: "a Meta", "o Zernio". Se demorou, a mensagem pode ter saído. */
export const motivoSemResposta = (quem: string, demorou: boolean): string =>
  demorou
    ? `${quem.charAt(0).toUpperCase()}${quem.slice(1)} não confirmou o envio. ${CONFERIR_ANTES}`
    : `Não foi possível falar com ${quem}. ${ESPERE}`;

// Meta --------------------------------------------------------------------------
// developers.facebook.com/docs/whatsapp/cloud-api/support/error-codes

/** Código da janela de 24 horas: fora dela só entra modelo aprovado. */
export const JANELA_FECHADA = 131047;

const MUITOS_ENVIOS = `Muitos envios ao mesmo tempo. ${ESPERE}`;

const MOTIVOS_DA_META: Record<number, string> = {
  4: MUITOS_ENVIOS,
  190: `O acesso da Meta venceu. ${RECONECTAR}`,
  368: "A Meta bloqueou este número por um tempo, por violar as regras do WhatsApp. Veja o motivo no Gerenciador do WhatsApp.",
  80007: MUITOS_ENVIOS,
  130429: MUITOS_ENVIOS,
  130472: "A Meta não entregou esta mensagem de marketing. Espere o cliente escrever ou tente outro dia.",
  131021: "Este número é o mesmo que está enviando.",
  131026: "Esse número não recebe mensagens pelo WhatsApp (não existe ou não aceita mensagens de empresas).",
  131031: "A Meta bloqueou esta conta do WhatsApp. Veja o motivo no Gerenciador do WhatsApp.",
  131042: "A conta da Meta está com um problema de pagamento. Confira a forma de pagamento no Gerenciador do WhatsApp.",
  [JANELA_FECHADA]: "Passaram mais de 24 horas desde a última mensagem do cliente: envie um modelo aprovado para reabrir a conversa.",
  131048: "A Meta limitou os envios deste número porque pessoas marcaram as mensagens como spam.",
  131049: "A Meta não entregou esta mensagem de marketing, para o cliente não receber promoção demais. Tente outro dia.",
  131050: "O cliente pediu para não receber mensagens de marketing desta empresa.",
  131056: `Muitas mensagens para este cliente em pouco tempo. ${ESPERE}`,
  131062: "Este cliente não mostra o telefone, e este tipo de mensagem precisa dele.",
  132001: "Este modelo não existe nesse idioma ou ainda não foi aprovado. Confira no Gerenciador do WhatsApp.",
  132015: "A Meta pausou este modelo, porque muita gente reclamou dele. Escolha outro.",
  132016: "A Meta desativou este modelo. Escolha outro.",
  133010: `Este número ainda não está registrado na API oficial do WhatsApp. ${RECONECTAR}`,
};

const SO_DESTA_PESSOA = new Set([130472, 131021, 131026, 131030, JANELA_FECHADA, 131049, 131050, 131056, 131062]);
/** A falha é desta pessoa, e não do número que envia: as mensagens para os outros podem sair. */
export const soDestaPessoa = (codigo: unknown): boolean => SO_DESTA_PESSOA.has(Number(codigo));

export function motivoDaMeta(codigo: unknown, detalhe?: string | null): string {
  const conhecido = MOTIVOS_DA_META[Number(codigo)];
  if (conhecido) return conhecido;
  const numero = Number(codigo) ? ` (código ${Number(codigo)})` : "";
  return `A Meta não aceitou o envio${numero}${detalhe ? `: ${detalhe}` : "."}`;
}

// Evolution ---------------------------------------------------------------------

export function motivoDaEvolution(status: number, corpo: unknown): string {
  const dito = JSON.stringify(corpo ?? "");
  if (/"exists"\s*:\s*false/.test(dito)) return "Este número não tem WhatsApp.";
  if (/connection closed/i.test(dito)) return `O WhatsApp da empresa está desconectado. ${RECONECTAR}`;
  if (status === 401 || status === 403) return `O servidor Evolution não aceitou a chave salva. ${RECONECTAR}`;
  if (status === 404) return `O servidor Evolution não encontrou o WhatsApp da empresa. ${RECONECTAR}`;
  if (status === 429) return MUITOS_ENVIOS;
  if (status >= 500) return `O servidor Evolution deu erro ao enviar (${status}). ${ESPERE}`;
  return `O servidor Evolution não aceitou o envio (${status}).`;
}

// Zernio ------------------------------------------------------------------------

/** Instagram e Messenger, mais de 24 horas depois da última mensagem do cliente. */
const FORA_DA_JANELA_NO_DIRECT = 10;

const MOTIVOS_DO_ZERNIO: Record<string, string> = {
  not_thread_owner: "Outro aplicativo está com esta conversa. Responda por ele ou, na conta do Instagram ou do Facebook, deixe o Zernio como aplicativo principal das mensagens.",
  account_parked: "Esta conta está pausada no Zernio. Reative no painel do Zernio.",
  recipient_opted_out: "O cliente pediu para não receber mensagens desta conta.",
  account_read_only: `Esta conta foi conectada no Zernio só para leitura. ${RECONECTAR}`,
  attachment_fetch_failed: "O Zernio não conseguiu baixar o arquivo.",
};

/**
 * O erro que a rede social devolveu, repassado pelo Zernio: na resposta do envio ou
 * no aviso de que a mensagem não foi entregue. No WhatsApp o código é o da Meta.
 */
export function motivoDaRede(canal: string, falha: unknown): string {
  const f = no(falha) ?? {};
  const detalhe = texto(f.details) ?? texto(f.message) ?? texto(f.title);
  if (canal === "whatsapp") return motivoDaMeta(f.code, detalhe);
  if ((canal === "instagram" || canal === "facebook") && Number(f.code) === FORA_DA_JANELA_NO_DIRECT) {
    return "Passaram mais de 24 horas desde a última mensagem do cliente. Neste canal, só dá para responder depois que ele escrever de novo.";
  }
  return `A mensagem não foi entregue${detalhe ? `: ${detalhe}` : "."}`;
}

/** Como `soDestaPessoa`, no erro do Zernio. */
export function soDestaPessoaNoZernio(canal: string, corpo: unknown): boolean {
  const codigo = no(no(corpo)?.platformError)?.code;
  if (no(corpo)?.code === "recipient_opted_out") return true;
  return canal === "whatsapp" ? soDestaPessoa(codigo) : Number(codigo) === FORA_DA_JANELA_NO_DIRECT;
}

export function motivoDoZernio(canal: string, status: number, corpo: unknown): string {
  const c = no(corpo) ?? {};
  const conhecido = MOTIVOS_DO_ZERNIO[String(c.code ?? "")];
  if (conhecido) return conhecido;
  // Erro do lado da rede social: a mensagem pode ter chegado.
  if (status >= 500) return motivoSemResposta("o Zernio", true);
  const daRede = no(c.platformError);
  if (daRede?.code) return motivoDaRede(canal, { message: c.error, ...daRede });
  if (status === 401) return `O Zernio não aceitou a chave salva. ${RECONECTAR}`;
  if (status === 402) return "A conta do Zernio está com um problema de pagamento. Confira no painel do Zernio.";
  if (status === 429) return MUITOS_ENVIOS;
  const dito = texto(c.error);
  return `O Zernio não aceitou o envio${dito ? `: ${dito}` : ` (${status}).`}`;
}
