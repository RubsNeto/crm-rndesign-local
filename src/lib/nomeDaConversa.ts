import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import type { Conversation } from "@/hooks/useConversations";
import { telefoneNoCanal } from "@/lib/telefone";

type ComNome = Pick<Conversation, "channel" | "phone_number" | "channel_contact_name"> & {
  contact: { first_name: string; last_name: string | null } | null;
};

/** O telefone como a equipe lê. null: o canal não tem telefone, ou a pessoa não mostra o dela. */
export const telefoneDaConversa = (c: Pick<ComNome, "channel" | "phone_number">): string | null =>
  telefoneNoCanal(c.channel, c.phone_number);

/** Quem é: o contato do CRM, o nome que veio do canal, o telefone ou, sem nada disso, de que canal veio. */
export function conversationName(c: ComNome): string {
  const doContato = [c.contact?.first_name, c.contact?.last_name].filter(Boolean).join(" ").trim();
  return doContato || c.channel_contact_name?.trim() || telefoneDaConversa(c) || `Contato do ${channelMeta(c.channel).label}`;
}
