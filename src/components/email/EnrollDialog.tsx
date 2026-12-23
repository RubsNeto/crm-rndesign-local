import { useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useBuscaDeContatos } from "@/hooks/useBuscaDeVinculos";
import { useEnrollContacts } from "@/hooks/useEmailSequences";
import { useTextoComPausa } from "@/hooks/useTextoComPausa";
import { textoDoErro } from "@/lib/erroNaTela";

/** Quantos aparecem de uma vez. A busca acha os outros, e quem já foi marcado continua marcado. */
const LIMITE = 100;

interface Props {
  sequenceId: string | null;
  onOpenChange: (open: boolean) => void;
}

/** Seleciona contatos (com e-mail) para inscrever numa sequência. */
export function EnrollDialog({ sequenceId, onOpenChange }: Props) {
  const enroll = useEnrollContacts();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Só contatos com e-mail podem entrar numa sequência de e-mails.
  const { data: filtered = [], isLoading } = useBuscaDeContatos(useTextoComPausa(search), { comEmail: true, limite: LIMITE });

  const toggle = (id: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    setSelected(next);
  };

  const submit = async () => {
    if (!sequenceId || selected.size === 0) {
      toast.error("Selecione ao menos um contato.");
      return;
    }
    try {
      const { enrolled } = await enroll.mutateAsync({ sequenceId, contactIds: [...selected] });
      toast.success(enrolled > 0 ? `${enrolled} contato(s) inscrito(s).` : "Todos já estavam inscritos.");
      setSelected(new Set());
      onOpenChange(false);
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível inscrever. Tente de novo."));
    }
  };

  return (
    <Dialog open={!!sequenceId} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Inscrever contatos</DialogTitle>
          <DialogDescription>Apenas contatos com e-mail aparecem aqui.</DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
          <Input className="pl-8" placeholder="Buscar contato" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        <div className="max-h-72 space-y-1 overflow-y-auto" data-via-mask>
          {filtered.length === 0 ? (
            <p className="py-4 text-center text-sm" style={{ color: "var(--via-text-muted)" }}>
              {isLoading ? "Carregando…" : "Nenhum contato com e-mail."}
            </p>
          ) : (
            filtered.map((contact) => {
              const name = contact.nome || contact.detalhe;
              return (
                <label key={contact.id} className="flex cursor-pointer items-center gap-2 rounded-md p-1.5 hover:bg-accent">
                  <Checkbox checked={selected.has(contact.id)} onCheckedChange={(c) => toggle(contact.id, c === true)} />
                  <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                  <span className="shrink-0 text-xs" style={{ color: "var(--via-text-muted)" }}>{contact.detalhe}</span>
                </label>
              );
            })
          )}
        </div>

        {filtered.length === LIMITE && (
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
            Mostrando {LIMITE} contatos. Busque pelo nome para achar os outros.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={enroll.isPending || selected.size === 0}>
            Inscrever {selected.size > 0 ? `(${selected.size})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
