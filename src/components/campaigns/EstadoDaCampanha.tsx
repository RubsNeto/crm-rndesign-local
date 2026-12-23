import { CalendarClock, CircleX } from "lucide-react";
import { Estado, type TomEstado } from "@/components/via";
import { CAMPAIGN_STATUS_LABEL } from "@/hooks/useCampaigns";

/** O estado da campanha: o texto diz, o ícone e a cor reforçam. */
const ESTADO: Record<string, { tom: TomEstado; icone?: JSX.Element }> = {
  draft: { tom: "neutro" },
  scheduled: { tom: "neutro", icone: <CalendarClock size={16} strokeWidth={2} /> },
  sending: { tom: "andamento" },
  paused: { tom: "atencao" },
  completed: { tom: "sucesso" },
  cancelled: { tom: "neutro", icone: <CircleX size={16} strokeWidth={2} /> },
};

export function EstadoDaCampanha({ status }: { status: string }) {
  const e = ESTADO[status] ?? { tom: "neutro" as const };
  return <Estado tom={e.tom} icone={e.icone} rotulo={CAMPAIGN_STATUS_LABEL[status] ?? status} />;
}
