import { Moon } from "lucide-react";
import { useAIConfig } from "@/hooks/useAIConfig";
import { useChannelAccounts } from "@/hooks/useChannelAccounts";
import { useOrganization } from "@/hooks/useSetup";
import { avisoDaIA } from "@/lib/iaAgora";

/** No topo da conversa que está com a IA: por que ela não responde agora e quando volta. */
export function IaParada({ contaId }: { contaId: string | null }) {
  const { data: ia } = useAIConfig();
  const { data: contas } = useChannelAccounts();
  const { data: empresa } = useOrganization();
  if (!contas || !empresa) return null;
  const aviso = avisoDaIA(ia, contas.find((c) => c.id === contaId), empresa.timezone);
  if (!aviso) return null;
  return (
    <span
      className="inline-flex min-w-0 items-center gap-1"
      style={{ color: "var(--via-tinta-2)" }}
      data-testid="conversa-ia-parada"
    >
      <Moon className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {aviso}
    </span>
  );
}
