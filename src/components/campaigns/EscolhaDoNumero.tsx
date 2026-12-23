import { CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rotuloDaConta } from "@/hooks/useChannelAccounts";
import type { ContaDaCampanha } from "@/lib/campaign-channels";

/** De qual número são os modelos: cada um tem os seus. Só aparece com mais de um. */
export function EscolhaDoNumero({ id, contas, valor, aoMudar }: {
  id: string;
  contas: readonly ContaDaCampanha[];
  valor: string;
  aoMudar: (conta: string) => void;
}) {
  if (contas.length < 2) return null;
  return (
    <CampoDeEscolha id={id} rotulo="Número" largura="media">
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger id={id} className={classesCampo.gatilho} data-testid={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {contas.map((c) => <SelectItem key={c.id} value={c.id}>{rotuloDaConta(c)}</SelectItem>)}
        </SelectContent>
      </Select>
    </CampoDeEscolha>
  );
}
