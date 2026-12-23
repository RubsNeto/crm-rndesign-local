import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { opcoesDeResponsavel } from "@/components/deals/negocios";
import { usePassarConversa, type Conversation } from "@/hooks/useConversations";
import { useMeuAlcance } from "@/hooks/useMeuAlcance";
import { useOrgMembers } from "@/hooks/useOrgMembers";
import { textoDoErro } from "@/lib/erroNaTela";

const QUEUE = "__queue__";

interface Props {
  conversation: Pick<Conversation, "id" | "assigned_to" | "contact"> | null;
  onOpenChange: (open: boolean) => void;
}

/** Transfere a conversa para outra pessoa, com ou sem o cliente, ou devolve à fila. */
export function TransferDialog({ conversation, onOpenChange }: Props) {
  const { data: members } = useOrgMembers();
  const { eu, veTudo } = useMeuAlcance();
  const passar = usePassarConversa();
  const [target, setTarget] = useState<string>(QUEUE);
  const [comCliente, setComCliente] = useState(false);

  const id = conversation?.id ?? null;
  useEffect(() => {
    if (!id) return;
    setTarget(QUEUE);
    setComCliente(false);
  }, [id]);

  const pessoas = useMemo(
    () => opcoesDeResponsavel((members ?? []).filter((m) => m.id !== conversation?.assigned_to), eu),
    [members, conversation?.assigned_to, eu],
  );
  const nome = members?.find((m) => m.id === target)?.full_name;
  const dono = conversation?.contact?.owner_id ?? null;
  const doMeuTime = members?.some((m) => m.id === dono && m.manager_id === eu);
  // Cliente sem dono já fica com quem atende; cliente de um colega, só quem cuida do time passa.
  const podeLevarOCliente = !!nome && !!dono && dono !== target && (veTudo || dono === eu || !!doMeuTime);

  const handleTransfer = async () => {
    if (!conversation) return;
    try {
      await passar.mutateAsync({
        conversationId: conversation.id,
        para: target === QUEUE ? null : target,
        comOCliente: podeLevarOCliente && comCliente,
      });
      toast.success(target === QUEUE ? "Conversa devolvida à fila." : `Conversa com ${nome ?? "outra pessoa"}.`);
      onOpenChange(false);
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível transferir a conversa. Tente de novo."));
    }
  };

  return (
    <Dialog open={!!conversation} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto" data-testid="transfer-dialog">
        <DialogHeader>
          <DialogTitle>Transferir conversa</DialogTitle>
          <DialogDescription>
            Escolha quem vai atender. Na fila, o cliente fica sem responsável até alguém assumir.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="transfer-target">Quem atende</Label>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger id="transfer-target" data-testid="transfer-target">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={QUEUE}>Fila da equipe</SelectItem>
              {pessoas.map((p) => <SelectItem key={p.id} value={p.id}>{p.rotulo}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {podeLevarOCliente && (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm" style={{ color: "var(--via-tinta)" }}>
            <Checkbox
              className="mt-0.5"
              checked={comCliente}
              onCheckedChange={(v) => setComCliente(v === true)}
              data-testid="transfer-com-cliente"
            />
            <span>
              Passar o cliente também
              <span className="block text-xs" style={{ color: "var(--via-tinta-3)" }}>
                Os negócios e as tarefas em aberto vão junto.
              </span>
            </span>
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleTransfer} disabled={passar.isPending} data-testid="transfer-confirmar">
            Transferir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
