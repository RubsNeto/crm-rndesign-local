import type { ComponentType } from "react";
import {
  AtSign, Cloud, Facebook, Instagram, Linkedin, MessageCircle, MessageSquare, Music2, Send, Slack, Twitter, Youtube,
  type LucideIcon, type LucideProps,
} from "lucide-react";
import { Logos } from "@/components/brand/Logos";

type IconType = ComponentType<LucideProps>;

/** O ícone do canal: o logo da marca, na edição que mostra logos; senão, o desenho genérico. */
function iconeDoCanal(canal: string, Generico: LucideIcon): IconType {
  return function IconeDoCanal(props) {
    return <Logos ids={[canal]} size={Number(props.size ?? 16)} className={props.className} senao={<Generico {...props} />} />;
  };
}

/** Metadados de cada canal de atendimento (rótulo + ícone). */
export const CHANNEL_META: Record<string, { label: string; Icon: IconType }> = {
  whatsapp: { label: "WhatsApp", Icon: iconeDoCanal("whatsapp", MessageCircle) },
  instagram: { label: "Instagram", Icon: iconeDoCanal("instagram", Instagram) },
  facebook: { label: "Facebook", Icon: iconeDoCanal("facebook", Facebook) },
  telegram: { label: "Telegram", Icon: iconeDoCanal("telegram", Send) },
  twitter: { label: "Twitter/X", Icon: iconeDoCanal("twitter", Twitter) },
  youtube: { label: "YouTube", Icon: iconeDoCanal("youtube", Youtube) },
  reddit: { label: "Reddit", Icon: iconeDoCanal("reddit", MessageSquare) },
  bluesky: { label: "Bluesky", Icon: iconeDoCanal("bluesky", Cloud) },
  threads: { label: "Threads", Icon: iconeDoCanal("threads", AtSign) },
  tiktok: { label: "TikTok", Icon: iconeDoCanal("tiktok", Music2) },
  linkedin: { label: "LinkedIn", Icon: iconeDoCanal("linkedin", Linkedin) },
  sms: { label: "SMS", Icon: MessageSquare },
  rcs: { label: "RCS", Icon: MessageSquare },
  slack: { label: "Slack", Icon: iconeDoCanal("slack", Slack) },
  imessage: { label: "iMessage", Icon: MessageCircle },
};

/** Canal que a tela ainda não conhece aparece com o próprio nome, e não como WhatsApp. */
export function channelMeta(channel: string | null | undefined) {
  const canal = channel || "whatsapp";
  return CHANNEL_META[canal] ?? { label: canal[0].toUpperCase() + canal.slice(1), Icon: MessageSquare };
}

/** Badge compacto do canal: só o ícone (com title) ou ícone + rótulo. */
export function ChannelBadge({
  channel, showLabel = false, className = "",
}: {
  channel: string | null | undefined;
  showLabel?: boolean;
  className?: string;
}) {
  const { label, Icon } = channelMeta(channel);
  if (showLabel) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${className}`}
        style={{ background: "var(--via-surface)", color: "var(--via-text-body)" }}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
        {label}
      </span>
    );
  }
  return (
    // role="img": aria-label em <span> sem role é atributo proibido pela ARIA
    // (axe: aria-prohibited-attr). Com role, o ícone vira imagem nomeada.
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${className}`}
      style={{ background: "var(--via-surface)", color: "var(--via-text-muted)" }}
      title={label}
      role="img"
      aria-label={label}
    >
      <Icon className="h-3 w-3" strokeWidth={1.5} />
    </span>
  );
}
