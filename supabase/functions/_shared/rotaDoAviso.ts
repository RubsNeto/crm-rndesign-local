// Para onde leva cada aviso. O sino do app e o link que vai no e-mail e no WhatsApp usam
// a mesma lista. As duas cópias tinham se separado: o link do e-mail abria a caixa de
// e-mail quando o aviso era de uma conversa, e o sino não abria nada.

/** A rota do app, ou null quando o aviso não aponta para nada que tenha tela. */
export function rotaDoAviso(tipo: string | null | undefined, id: string | null | undefined): string | null {
  if (!id) return null;
  const alvo = encodeURIComponent(id);
  switch (tipo) {
    case "deal": return `/deals/${alvo}`;
    case "contact": return `/contacts/${alvo}`;
    case "company": return "/companies";
    case "product": return "/products";
    case "activity": return "/tasks";
    case "appointment": return "/agenda";
    // Avisos antigos da IA gravaram a conversa com o segundo nome.
    case "conversation":
    case "whatsapp_conversation": return `/whatsapp?conversa=${alvo}`;
    case "channel_account": return "/settings/canais";
    case "campaign": return `/settings/campaigns?campanha=${alvo}`;
    case "import": return "/settings/importacao?secao=historico";
    case "ferramenta_da_empresa": return "/settings/integrations";
    default: return null;
  }
}
