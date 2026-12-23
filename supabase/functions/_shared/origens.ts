// O nome de cada origem de contato, como a tela mostra. O painel do My Dashboard lê o mesmo.

/** As origens que o próprio CRM grava. A de canal ("whatsapp") tem o nome do canal. */
export const NOMES_DAS_ORIGENS: ReadonlyMap<string, string> = new Map([
  ["whatsapp", "WhatsApp"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["telegram", "Telegram"], ["twitter", "Twitter/X"],
  ["youtube", "YouTube"], ["reddit", "Reddit"], ["bluesky", "Bluesky"], ["threads", "Threads"], ["tiktok", "TikTok"], ["linkedin", "LinkedIn"],
  ["sms", "SMS"], ["rcs", "RCS"], ["slack", "Slack"], ["imessage", "iMessage"],
  ["meta_ads", "Anúncio na Meta"],
  ["google_ads", "Anúncio no Google"],
  ["tiktok_ads", "Anúncio no TikTok"],
  ["linkedin_ads", "Anúncio no LinkedIn"],
  ["capture_form", "Formulário de captura"],
  ["flowcrm", "Webhook de entrada"],
  ["import", "Importação"],
  ["manual", "Cadastro manual"],
]);

export const chaveDaOrigem = (origem: string) => origem.trim().toLowerCase();

/** O nome da origem: a conhecida pelo nome dela, e a que veio de fora com a primeira maiúscula. */
export function rotuloDaOrigem(origem: string): string {
  return NOMES_DAS_ORIGENS.get(chaveDaOrigem(origem)) ?? origem.charAt(0).toLocaleUpperCase("pt-BR") + origem.slice(1);
}

/** O caminho de volta: "WhatsApp" escrito à mão ou numa planilha é a mesma origem que o CRM grava como "whatsapp". */
export function origemEscrita(texto: string): string | null {
  const escrita = texto.trim();
  const conhecida = [...NOMES_DAS_ORIGENS].find(([, nome]) => chaveDaOrigem(nome) === chaveDaOrigem(escrita));
  return conhecida?.[0] ?? (escrita || null);
}
