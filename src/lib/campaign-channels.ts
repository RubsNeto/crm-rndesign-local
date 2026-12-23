import type { ContaDeCanal } from "@/hooks/useChannelAccounts";

/**
 * Por onde cada canal pode mandar uma campanha. A Evolution nunca manda em massa (é conexão
 * não oficial, e o WhatsApp bloqueia o número), e a conta que só responde não começa conversa.
 * O servidor confere tudo de novo na hora do envio (campaign-dispatcher).
 */
export type CampaignProvider = "meta_official" | "zernio";
export type CampaignChannel = "whatsapp" | "twitter" | "bluesky" | "reddit";

/** Nos outros canais (Instagram, Messenger, Telegram) só dá para responder quem escreveu primeiro. */
const QUEM_COMECA: Record<CampaignChannel, readonly CampaignProvider[]> = {
  whatsapp: ["meta_official", "zernio"],
  twitter: ["zernio"],
  bluesky: ["zernio"],
  reddit: ["zernio"],
};
const CANAIS = Object.keys(QUEM_COMECA) as CampaignChannel[];

export const PROVIDER_LABEL: Record<CampaignProvider, string> = {
  meta_official: "API Oficial (Meta)",
  zernio: "Zernio",
};

const SEM_CONTA: Record<CampaignProvider, string> = {
  meta_official: "Nenhum número da API oficial está ligado.",
  zernio: "Nenhuma conta deste canal está ligada no Zernio.",
};
const SO_RESPONDE = "Esta conta só responde. Mude em Configurações › Canais para ela também começar conversas.";

export type ContaDaCampanha = Pick<ContaDeCanal, "id" | "provider" | "channel" | "role" | "is_active" | "label" | "detalhe">;

export interface OpcaoDeEnvio {
  provider: CampaignProvider;
  /** null quando o provedor não tem conta neste canal. */
  conta: ContaDaCampanha | null;
  /** Por que não dá para usar agora; null quando dá. */
  motivo: string | null;
}

/** Cada conta que o canal tem e, no provedor sem nenhuma, o motivo. */
export function opcoesDeEnvio(canal: CampaignChannel, contas: readonly ContaDaCampanha[]): OpcaoDeEnvio[] {
  return QUEM_COMECA[canal].flatMap((provider): OpcaoDeEnvio[] => {
    const daqui = contas.filter((c) => c.is_active && c.provider === provider && c.channel === canal);
    if (daqui.length === 0) return [{ provider, conta: null, motivo: SEM_CONTA[provider] }];
    return daqui.map((conta) => ({ provider, conta, motivo: conta.role === "passivo" ? SO_RESPONDE : null }));
  });
}

/** Os canais em que a empresa consegue disparar hoje. */
export const canaisDaCampanha = (contas: readonly ContaDaCampanha[]): CampaignChannel[] =>
  CANAIS.filter((canal) => opcoesDeEnvio(canal, contas).some((o) => !o.motivo));

/** Tem conta que serviria, mas todas só respondem: falta mudar o papel dela, e não conectar outra. */
export const todasSoRespondem = (contas: readonly ContaDaCampanha[]): boolean =>
  CANAIS.some((canal) => opcoesDeEnvio(canal, contas).some((o) => o.motivo === SO_RESPONDE)) && canaisDaCampanha(contas).length === 0;

/**
 * O WhatsApp só deixa começar conversa com modelo aprovado. Pelo Zernio ele é obrigatório; na
 * Meta, sem modelo a mensagem chega só a quem escreveu nas últimas 24 horas.
 */
export const requiresTemplate = (canal: CampaignChannel, provider: CampaignProvider): boolean =>
  canal === "whatsapp" && provider === "zernio";

/** Os números que têm modelos de mensagem: os do WhatsApp na API oficial e no Zernio. */
export const contasComModelos = <C extends ContaDaCampanha>(contas: readonly C[]): C[] =>
  contas.filter((c) => c.is_active && c.channel === "whatsapp" && c.provider !== "evolution");
