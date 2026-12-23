import { Link } from "react-router-dom";
import { CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { MessageTemplate, useMessageTemplates } from "@/hooks/useMessageTemplates";
import { textoDoErro } from "@/lib/erroNaTela";
import { chaveDoModelo, modeloDaChave, modelosAprovados, SEM_MODELO } from "@/lib/modelosAprovados";

/**
 * A escolha de um modelo aprovado do WhatsApp. O modelo já gravado continua na lista mesmo
 * quando o provedor não o traz mais, com o porquê: some-lo faria a etapa parecer sem modelo.
 */
export function EscolhaDoModelo({
  id,
  rotulo = "Modelo aprovado",
  leitura,
  valor,
  aoMudar,
  semModelo,
  dica,
  soCom,
  aoSair,
}: {
  id: string;
  rotulo?: string;
  /** O `useMessageTemplates` do número: quem abre a janela também usa o texto do modelo. */
  leitura: Pick<ReturnType<typeof useMessageTemplates>, "data" | "error" | "isLoading">;
  /** A chave do modelo, SEM_MODELO ou vazio (a pessoa ainda não escolheu). */
  valor: string;
  aoMudar: (valor: string) => void;
  /** O nome da opção de não usar modelo. Sem ele, a escolha é obrigatória. */
  semModelo?: string;
  dica: string;
  /** Só os modelos que cabem ali, e o que eles precisam ter ("com uma variável só"). */
  soCom?: { serve: (m: MessageTemplate) => boolean; pede: string };
  /** Fecha a janela de quem vai criar um modelo. */
  aoSair?: () => void;
}) {
  const aprovados = modelosAprovados(leitura.data).filter((m) => !soCom || soCom.serve(m));
  const gravado = modeloDaChave(valor);
  const fora = gravado && !aprovados.some((m) => chaveDoModelo(m) === valor) ? gravado : null;
  const erro = leitura.error ? textoDoErro(leitura.error, "Não foi possível carregar os modelos. Tente de novo.")
    : fora && leitura.data ? (soCom ? `Este modelo não serve aqui. Escolha um aprovado neste número, ${soCom.pede}.` : "Este modelo não está mais aprovado neste número. Escolha outro.")
    : undefined;

  return (
    <CampoDeEscolha
      id={id}
      rotulo={rotulo}
      erro={erro}
      dica={
        leitura.data && aprovados.length === 0 ? (
          <>
            Este número ainda não tem modelo aprovado{soCom && ` ${soCom.pede}`}.{" "}
            <Link to="/settings/campaigns?tab=templates" className="underline" onClick={aoSair}>Criar um modelo</Link>
          </>
        ) : dica
      }
    >
      <Select value={valor} onValueChange={aoMudar} disabled={leitura.isLoading}>
        <SelectTrigger
          id={id}
          className={classesCampo.gatilho}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? `${id}-erro` : `${id}-dica`}
          data-testid={id}
        >
          <SelectValue placeholder={leitura.isLoading ? "Carregando…" : "Escolha o modelo"} />
        </SelectTrigger>
        <SelectContent>
          {fora && <SelectItem value={valor}>{fora.nome} ({fora.idioma})</SelectItem>}
          {aprovados.map((m) => <SelectItem key={chaveDoModelo(m)} value={chaveDoModelo(m)}>{m.name} ({m.language})</SelectItem>)}
          {semModelo && <SelectItem value={SEM_MODELO}>{semModelo}</SelectItem>}
        </SelectContent>
      </Select>
    </CampoDeEscolha>
  );
}
