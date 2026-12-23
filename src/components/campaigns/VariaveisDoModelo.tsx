import { Campo, CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FONTES_DA_VARIAVEL, previaDoModelo, type FonteDaVariavel, type VariavelDoModelo } from "@/lib/variaveisDoModelo";
import { s } from "./estilos";

/**
 * De onde sai cada {{1}}, {{2}} de um modelo aprovado: um dado do contato ou um texto fixo, com
 * a prévia embaixo. Antes a pessoa digitava {{nome}} na ordem certa, e errar a ordem fazia a
 * Meta recusar o envio sem dizer por quê.
 */
export function VariaveisDoModelo({
  id,
  corpo,
  variaveis,
  aoMudar,
  comAtendente = false,
}: {
  /** Começo dos ids dos campos: duas destas listas podem estar na mesma tela. */
  id: string;
  /** O texto do modelo, com {{1}}, {{2}}... */
  corpo: string;
  variaveis: VariavelDoModelo[];
  aoMudar: (variaveis: VariavelDoModelo[]) => void;
  /** Só a conversa tem quem atende: na campanha essa opção não existe. */
  comAtendente?: boolean;
}) {
  const fontes = FONTES_DA_VARIAVEL.filter((f) => comAtendente || f.valor !== "agente");
  const mudar = (indice: number, mudanca: Partial<VariavelDoModelo>) =>
    aoMudar(variaveis.map((v, i) => (i === indice ? { ...v, ...mudanca } : v)));

  return (
    <div className={s.formulario} data-testid={`${id}-variaveis`}>
      {variaveis.map((variavel, indice) => {
        const numero = indice + 1;
        const fixo = variavel.fonte === "fixo";
        return (
          <div key={numero} className={s.grade}>
            <CampoDeEscolha id={`${id}-${numero}-fonte`} rotulo={`Variável {{${numero}}}`}>
              <Select value={variavel.fonte} onValueChange={(fonte) => mudar(indice, { fonte: fonte as FonteDaVariavel })}>
                <SelectTrigger id={`${id}-${numero}-fonte`} className={classesCampo.gatilho} data-testid={`${id}-${numero}-fonte`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {fontes.map((f) => <SelectItem key={f.valor} value={f.valor}>{f.rotulo}</SelectItem>)}
                </SelectContent>
              </Select>
            </CampoDeEscolha>
            <Campo
              id={`${id}-${numero}-valor`}
              rotulo={fixo ? "Texto para todos" : "Se faltar no contato"}
              placeholder={fixo ? undefined : "Opcional"}
              value={variavel.valor}
              onChange={(e) => mudar(indice, { valor: e.target.value })}
              data-testid={`${id}-${numero}-valor`}
            />
          </div>
        );
      })}
      {variaveis.some((v) => v.fonte !== "fixo" && !v.valor.trim()) && (
        <p className={s.texto}>Sem o dado e sem um texto no lugar, a mensagem não sai para aquele contato.</p>
      )}
      <div className={s.bloco}>
        <p className={`m-0 ${s.blocoApoio}`}>Como vai chegar</p>
        <p className={s.previa} data-testid={`${id}-previa`}>{previaDoModelo(corpo, variaveis)}</p>
      </div>
    </div>
  );
}
