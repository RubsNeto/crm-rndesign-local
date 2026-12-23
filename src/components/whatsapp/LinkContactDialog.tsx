import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Search, UserPlus } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBuscaDeContatos } from "@/hooks/useBuscaDeVinculos";
import { useCheckDuplicateContact, useCreateContact } from "@/hooks/useContacts";
import { useLinkConversationContact, type Conversation } from "@/hooks/useConversations";
import { useTextoComPausa } from "@/hooks/useTextoComPausa";
import { nomeDoContato } from "@/components/contacts/contato";
import { textoDoErro } from "@/lib/erroNaTela";
import { telefoneDaConversa } from "@/lib/nomeDaConversa";

interface Props {
  conversation: Conversation | null;
  onOpenChange: (open: boolean) => void;
}

/** Vincula a conversa a um contato existente ou cria um novo a partir do canal. */
export function LinkContactDialog({ conversation, onOpenChange }: Props) {
  const createContact = useCreateContact();
  const conferir = useCheckDuplicateContact();
  const linkContact = useLinkConversationContact();
  const [search, setSearch] = useState("");
  const { data: matches = [], isLoading } = useBuscaDeContatos(useTextoComPausa(search), { limite: 8 });

  const suggestedName = conversation?.channel_contact_name?.trim() || "";

  const telefone = conversation && telefoneDaConversa(conversation);

  const link = async (contactId: string, aviso = "Contato vinculado à conversa.") => {
    if (!conversation) return;
    try {
      await linkContact.mutateAsync({ id: conversation.id, contactId });
      toast.success(aviso);
      onOpenChange(false);
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível vincular. Tente de novo."));
    }
  };

  const createAndLink = async () => {
    if (!conversation) return;
    try {
      // O telefone já pode ser de alguém do CRM, escrito de outro jeito: criar de novo duplicaria.
      const dono = telefone ? (await conferir.mutateAsync({ whatsapp_phone: conversation.phone_number })).porTelefone : null;
      if (dono) return await link(dono.id, `Este telefone já é de ${nomeDoContato(dono)}. A conversa foi vinculada a esse contato.`);

      const [primeiro, ...resto] = suggestedName ? suggestedName.split(/\s+/) : [telefone ?? "Sem nome"];
      const criado = await createContact.mutateAsync({
        first_name: primeiro,
        last_name: resto.join(" ") || null,
        status: "lead",
        source: conversation.channel ?? "whatsapp",
        ...(conversation.channel === "whatsapp" && telefone
          ? { whatsapp_phone: conversation.phone_number }
          : {
              custom_fields: {
                channel: conversation.channel,
                channel_contact_id: conversation.channel_contact_id ?? conversation.phone_number,
              },
            }),
      });
      await link(criado.id, "Contato criado e vinculado.");
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível criar o contato. Tente de novo."));
    }
  };

  const busy = conferir.isPending || createContact.isPending || linkContact.isPending;

  return (
    <Dialog open={!!conversation} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto" data-testid="link-contact-dialog">
        <DialogHeader>
          <DialogTitle>Vincular contato</DialogTitle>
          <DialogDescription>
            Ligue esta conversa a um contato do CRM ou crie um novo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-3 h-4 w-4" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-hidden="true" />
            <Input
              className="pl-8"
              aria-label="Buscar contato"
              placeholder="Nome, telefone ou e-mail"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
          </div>

          <div className="max-h-56 overflow-y-auto rounded-md border" style={{ borderColor: "var(--via-border)" }}>
            {isLoading ? (
              <p className="p-3 text-sm" style={{ color: "var(--via-text-muted)" }}>Carregando…</p>
            ) : matches.length === 0 ? (
              <p className="p-3 text-sm" style={{ color: "var(--via-text-muted)" }}>Nenhum contato encontrado.</p>
            ) : (
              <ul data-via-mask>
                {matches.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => link(c.id)}
                      disabled={busy}
                      className="flex min-h-11 w-full flex-col justify-center border-b px-3 py-2 text-left transition-colors hover:bg-[var(--via-ciano-nevoa)] focus-visible:outline-none focus-visible:[box-shadow:var(--via-anel-dentro)] disabled:opacity-60"
                      style={{ borderColor: "var(--via-border)" }}
                    >
                      <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
                        {c.nome || "Sem nome"}
                      </span>
                      {c.detalhe && <span className="text-xs" style={{ color: "var(--via-text-muted)" }}>{c.detalhe}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Button onClick={createAndLink} disabled={busy} className="w-full gap-1.5">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <UserPlus className="h-4 w-4" strokeWidth={1.5} />}
            Criar novo{suggestedName ? `: “${suggestedName}”` : " contato"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
