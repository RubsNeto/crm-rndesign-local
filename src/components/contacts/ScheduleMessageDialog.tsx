import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useScheduleMessage } from "@/hooks/useScheduledMessages";
import { useContact } from "@/hooks/useContacts";
import { VARIAVEIS_MENSAGEM, valoresDaPessoa } from "@/lib/messageVars";
import { CampoComVariaveis } from "@/components/CampoComVariaveis";
import { textoDoErro } from "@/lib/erroNaTela";
import { deInputLocal, foraDeBrasilia, limitesDoCampo, paraInputLocal } from "@/lib/horaDeBrasilia";

const QUARTO_DE_HORA_MS = 15 * 60_000;

/** Valor inicial do campo: daqui a 1h, arredondado ao quarto de hora. */
function daquiUmaHora(): string {
  return paraInputLocal(new Date(Math.ceil((Date.now() + 60 * 60_000) / QUARTO_DE_HORA_MS) * QUARTO_DE_HORA_MS));
}

/**
 * Agenda uma mensagem avulsa para o contato (usado na ficha e no inbox). Sai no minuto
 * marcado, pela conversa aberta ou, da ficha, pela mais recente do contato.
 */
export function ScheduleMessageDialog({
  open,
  onOpenChange,
  contactId,
  conversationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  conversationId?: string | null;
}) {
  const agendar = useScheduleMessage();
  const { data: contato } = useContact(open ? contactId : null);
  const [quando, setQuando] = useState(daquiUmaHora);
  const [mensagem, setMensagem] = useState("");

  const valores = valoresDaPessoa(contato);

  const submeter = async () => {
    const instante = deInputLocal(quando);
    if (!instante) {
      toast.error("Confira a data e a hora da mensagem.");
      return;
    }
    try {
      await agendar.mutateAsync({
        contactId,
        conversationId,
        message: mensagem,
        scheduledAt: instante.toISOString(),
      });
      toast.success("Mensagem agendada.");
      setMensagem("");
      setQuando(daquiUmaHora());
      onOpenChange(false);
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível agendar. Tente de novo."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* No celular a janela rola por dentro: o botão de agendar fica alcançável. */}
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Agendar mensagem</DialogTitle>
          <DialogDescription>
            Sai sozinha no horário escolhido, pela conversa do contato. Se não sair, você recebe um
            aviso com o motivo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="agendar-quando">Data e hora</Label>
            <Input
              id="agendar-quando"
              type="datetime-local"
              {...limitesDoCampo()}
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
              aria-describedby={foraDeBrasilia() ? "agendar-quando-fuso" : undefined}
              data-testid="agendar-quando"
            />
            {foraDeBrasilia() ? (
              <p id="agendar-quando-fuso" className="text-xs" style={{ color: "var(--via-tinta-2)" }}>No horário de Brasília.</p>
            ) : null}
          </div>
          <CampoComVariaveis
            id="agendar-mensagem"
            label="Mensagem"
            value={mensagem}
            onChange={setMensagem}
            variaveis={VARIAVEIS_MENSAGEM}
            valores={valores}
            placeholder="Olá {{contact.first_name}}! Passando para lembrar…"
            testId="agendar-mensagem"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submeter} disabled={agendar.isPending || !mensagem.trim()} data-testid="agendar-confirmar" data-via-event="agendar_mensagem">
            Agendar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
