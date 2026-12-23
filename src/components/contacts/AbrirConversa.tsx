import { MessageCircle } from "lucide-react";
import { BotaoLink } from "@/components/via";
import { useConversasDoContato } from "@/hooks/useConversations";

/** O atalho para a conversa mais recente do contato. Sem nenhuma que a pessoa possa ver, não aparece. */
export function AbrirConversa({ contatoId }: { contatoId: string }) {
  const { data: conversas } = useConversasDoContato(contatoId);
  const recente = conversas?.[0];
  if (!recente) return null;
  return (
    <BotaoLink
      to={`/whatsapp?conversa=${recente.id}`}
      variante="contorno"
      tamanho="compacto"
      icone={<MessageCircle size={16} strokeWidth={1.5} />}
      data-testid="contact-abrir-conversa"
    >
      Abrir conversa
    </BotaoLink>
  );
}
