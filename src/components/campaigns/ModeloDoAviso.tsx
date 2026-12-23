import { EscolhaDoModelo } from "@/components/campaigns/EscolhaDoModelo";
import { useMessageTemplates, type MessageTemplate } from "@/hooks/useMessageTemplates";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";
import { chaveDoModelo, modeloDaChave, SEM_MODELO } from "@/lib/modelosAprovados";
import { contaDosAvisos } from "@/lib/qualConta";

/** O texto do aviso entra inteiro na única variável do modelo (supabase/functions/_shared/whatsappOrg.ts). */
const IDIOMA = "pt_BR";
const CABE_O_TEXTO = {
  serve: (m: MessageTemplate) => m.param_count === 1 && m.language === IDIOMA,
  pede: "em português e com uma variável só",
};

/**
 * O modelo aprovado que leva um aviso à equipe ou um lembrete ao contato. Só aparece quando o
 * número dos avisos é da Meta ou do Zernio: pelo Evolution o texto sai como foi escrito.
 */
export function ModeloDoAviso({ id, rotulo, valor, aoMudar, semModelo, dica }: {
  id: string;
  rotulo?: string;
  /** O nome do modelo gravado. */
  valor: string | null;
  aoMudar: (nome: string | null) => void;
  semModelo: string;
  dica: string;
}) {
  const conta = contaDosAvisos(useWhatsAppSetup().data?.contasAtivas ?? []);
  const oficial = !!conta && conta.provider !== "evolution";
  const modelos = useMessageTemplates(oficial, conta?.id);
  if (!oficial) return null;
  return (
    <EscolhaDoModelo
      id={id}
      rotulo={rotulo}
      leitura={modelos}
      valor={valor ? chaveDoModelo({ name: valor, language: IDIOMA }) : SEM_MODELO}
      aoMudar={(chave) => aoMudar(modeloDaChave(chave)?.nome ?? null)}
      semModelo={semModelo}
      dica={dica}
      soCom={CABE_O_TEXTO}
    />
  );
}
