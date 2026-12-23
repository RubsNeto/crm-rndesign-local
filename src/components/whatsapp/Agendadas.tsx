import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import type { Classes } from "@/components/via";
import { useCancelScheduledMessage, useScheduledMessages } from "@/hooks/useScheduledMessages";
import { textoDoErro } from "@/lib/erroNaTela";
import { formatDateTime } from "@/lib/format";
import estilos from "./Conversas.module.css";

const s = estilos as Classes<"link">;

interface Props {
  contatoId: string;
  /** As agendadas que já viraram mensagem nesta conversa: aparecem no lugar delas, e não aqui. */
  jaNaConversa: ReadonlySet<string>;
}

/**
 * O que está programado para este contato, no fim do histórico: sem isto a pessoa não sabe que
 * já há algo na fila e agenda de novo. Dá para desfazer enquanto não começou a sair.
 */
export function Agendadas({ contatoId, jaNaConversa }: Props) {
  const { data: agendadas } = useScheduledMessages(contatoId);
  const cancelar = useCancelScheduledMessage();
  const porSair = (agendadas ?? []).filter(
    (a) => (a.status === "pending" || a.status === "sending") && !jaNaConversa.has(a.id),
  );

  const cancelarEnvio = async (id: string) => {
    try {
      // Sem aviso de sucesso: ela some do fim da conversa na hora.
      await cancelar.mutateAsync({ id, contactId: contatoId });
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível cancelar. Tente de novo."));
    }
  };

  return porSair.map((agendada) => (
    <div key={agendada.id} className="flex justify-center" data-testid="mensagem-agendada">
      <div
        className="max-w-[80%] rounded-lg border border-dashed px-3 py-2 text-sm"
        style={{ borderColor: "var(--via-border)", color: "var(--via-text-body)" }}
      >
        <p className="mb-0.5 flex flex-wrap items-center gap-1 text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>
          <CalendarClock className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
          {agendada.status === "sending" ? "Enviando agora" : `Agendada para ${formatDateTime(agendada.scheduled_at)}`}
        </p>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{agendada.message}</p>
        {agendada.status === "pending" && (
          <button
            type="button"
            className={`${s.link} mt-1 text-xs`}
            onClick={() => void cancelarEnvio(agendada.id)}
            disabled={cancelar.isPending}
          >
            Cancelar envio
          </button>
        )}
      </div>
    </div>
  ));
}
