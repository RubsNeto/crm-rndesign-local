import { useSearchParams } from "react-router-dom";
import { Repeat } from "lucide-react";
import { EstadoVazio, Segmentado } from "@/components/via";
import { LinkBiblioteca } from "@/components/library/LinkBiblioteca";
import AutomationsSettings from "@/components/settings/AutomationsSettings";
import SequencesSettings from "@/components/settings/SequencesSettings";
import FollowupSettings from "@/components/settings/FollowupSettings";
import { s } from "@/components/settings/automacoes/estilos";
import { useEmailSequences } from "@/hooks/useEmailSequences";
import { useFollowupSteps } from "@/hooks/useFollowup";

const SECOES = ["regras", "cadencias"] as const;
type Secao = (typeof SECOES)[number];

// O testid é o mesmo nas duas opções: os e2e e os testes acham cada uma pelo nome.
const OPCOES = [
  { valor: "regras", rotulo: "Regras", testId: "automations-section" },
  { valor: "cadencias", rotulo: "Cadências", testId: "automations-section" },
] as const;

/**
 * Cadências: as sequências de e-mail e o follow-up de WhatsApp. Sem nenhuma das duas, a
 * tela tem um estado vazio só, aqui em cima, com a ação; as listas abaixo ficam com o
 * título e o "Nova", sem repetir o aviso.
 * As consultas são as mesmas das listas (o React Query não busca duas vezes).
 */
function Cadencias() {
  const { data: sequencias } = useEmailSequences();
  const { data: etapas } = useFollowupSteps();
  const nenhuma = sequencias?.length === 0 && etapas?.length === 0;
  return (
    <>
      {nenhuma ? (
        <div data-testid="cadencias-vazio">
          <EstadoVazio
            compacto
            icone={<Repeat size={20} strokeWidth={1.5} />}
            oQueFalta="Nenhuma cadência ainda"
            porQueImporta="Sequências de e-mail e o follow-up de WhatsApp retomam os contatos sozinhos. Comece do zero abaixo ou use uma pronta da Biblioteca."
            acao={<LinkBiblioteca rotulo="Ver cadências prontas" />}
          />
        </div>
      ) : null}
      <SequencesSettings semAvisoDeVazio={nenhuma} />
      <FollowupSettings semAvisoDeVazio={nenhuma} />
    </>
  );
}

/**
 * Configurações > Automações: tudo que roda sozinho. "Regras" (gatilho, condições e ações)
 * e "Cadências" (sequências de e-mail e follow-up de WhatsApp), num seletor à vista.
 * A parte vai no endereço (`?secao=regras|cadencias`): os links antigos, a Biblioteca e a
 * Ajuda abrem direto nela. O `?secao=funil` antigo é levado ao Funil pela `SettingsPage`;
 * qualquer outro valor abre em Regras.
 */
export default function AutomationsTab() {
  const [params, setParams] = useSearchParams();
  const alvo = params.get("secao");
  const secao: Secao = (SECOES as readonly string[]).includes(alvo ?? "") ? (alvo as Secao) : "regras";

  const trocar = (valor: Secao) => {
    const proximos = new URLSearchParams(params);
    proximos.set("secao", valor);
    setParams(proximos, { replace: true });
  };

  return (
    <div className={s.secoes} data-testid="settings-automacoes">
      <Segmentado<Secao>
        rotulo="Parte das automações"
        opcoes={OPCOES}
        valor={secao}
        aoMudar={trocar}
        className={s.seletor}
        testId="automations-secoes"
      />
      {secao === "regras" ? <AutomationsSettings /> : <Cadencias />}
    </div>
  );
}
