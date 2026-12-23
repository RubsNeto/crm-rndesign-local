import { useNavigate } from "react-router-dom";
import {
  Aviso, Botao, CartaoTopo, Estado, Tabela, type ColunaDaTabela, type TomEstado,
} from "@/components/via";
import { contagem, s } from "@/components/settings/automacoes/estilos";
import { nomeDaExecucao, useFollowupExecutions, type FollowupExecution } from "@/hooks/useFollowup";
import { quandoComHora } from "@/lib/format";
import { textoDoErro } from "@/lib/erroNaTela";

const STATUS_EXECUCAO: Record<string, { rotulo: string; tom: TomEstado }> = {
  pending: { rotulo: "Em andamento", tom: "andamento" },
  replied: { rotulo: "Respondeu", tom: "sucesso" },
  // As etapas acabaram e a pessoa não respondeu.
  completed: { rotulo: "Não respondeu", tom: "neutro" },
  limit_reached: { rotulo: "Não respondeu", tom: "neutro" },
  cancelled: { rotulo: "Parou", tom: "neutro" },
};

const SituacaoDaExecucao = ({ e }: { e: FollowupExecution }) => {
  const st = STATUS_EXECUCAO[e.status] ?? { rotulo: e.status, tom: "neutro" as const };
  // O motivo é o da última mensagem: a próxima etapa ainda pode sair.
  return <Estado tom={e.motivo ? "erro" : st.tom} rotulo={e.motivo ? "A última não saiu" : st.rotulo} />;
};
/** Quando sai a próxima tentativa, na data das listas (o dia de Brasília); sem ela, null. */
const quandoSaiAProxima = (e: FollowupExecution) =>
  e.status === "pending" && e.next_attempt_at ? quandoComHora(e.next_attempt_at) || null : null;
const proxima = (e: FollowupExecution) => quandoSaiAProxima(e) ?? "Nenhuma";

/**
 * O detalhe no celular. A próxima tentativa vem primeiro: no fim, era ela que o corte da
 * linha comia. Sem próxima, ela sai; a situação ao lado diz em que pé a conversa está.
 */
const detalheNoCelular = (e: FollowupExecution) => {
  if (e.motivo) return e.motivo;
  const quando = quandoSaiAProxima(e);
  const resto = `${e.step_order + 1}ª etapa · ${contagem(e.attempts, "tentativa", "tentativas")}`;
  return quando ? `Próxima: ${quando} · ${resto}` : resto;
};

/**
 * As conversas no follow-up: quem está nele, em que etapa e quando sai a próxima
 * tentativa. Morava na rota /followup; a reorganização de 2026-07-31 juntou a
 * configuração e o acompanhamento em Configurações > Automações > Cadências.
 */
export function FollowupExecucoes() {
  const navigate = useNavigate();
  const { data: execucoes, isLoading, error, refetch } = useFollowupExecutions();
  // Sem conversa no follow-up, a seção não abre outro aviso de "nada ainda" (a tela de
  // Cadências tem um só): a linha de apoio diz quando elas aparecem.
  const semConversas = !isLoading && !error && (execucoes ?? []).length === 0;

  const colunas: ColunaDaTabela<FollowupExecution>[] = [
    {
      id: "contato",
      titulo: "Contato",
      principal: true,
      celula: (e) => <span className={s.celulaTitulo}>{nomeDaExecucao(e)}</span>,
    },
    { id: "etapa", titulo: "Etapa", celula: (e) => `${e.step_order + 1}ª` },
    { id: "tentativas", titulo: "Tentativas", numero: true, celula: (e) => e.attempts },
    { id: "proxima", titulo: "Próxima tentativa", celula: proxima },
    {
      id: "situacao",
      titulo: "Situação",
      celula: (e) => (
        <span className={s.celulaDupla}>
          <SituacaoDaExecucao e={e} />
          {e.motivo && <span className={s.celulaApoio}>{e.motivo}</span>}
        </span>
      ),
    },
  ];

  return (
    <section className={s.secaoDeLista} aria-labelledby="followup-conversas-titulo">
      <CartaoTopo
        id="followup-conversas-titulo"
        titulo="Conversas no follow-up"
        apoio={
          semConversas
            ? "Quando uma conversa de WhatsApp ficar sem resposta, o follow-up entra em ação e o andamento aparece aqui."
            : "Quem recebeu, em que etapa está, quando sai a próxima e quem respondeu."
        }
      />
      {error ? (
        // O testid de erro é o que os e2e procuram para dizer que a tela quebrou.
        <div data-testid="error-state">
          <Aviso
            tom="erro"
            titulo="Não foi possível carregar as conversas"
            acao={<Botao variante="contorno" tamanho="compacto" onClick={() => refetch()}>Tentar de novo</Botao>}
          >
            {textoDoErro(error, "Tente de novo em alguns minutos.")}
          </Aviso>
        </div>
      ) : (
        <Tabela<FollowupExecution>
          rotulo="Conversas no follow-up"
          linhas={execucoes ?? []}
          chave={(e) => e.id}
          colunas={colunas}
          carregando={isLoading}
          vazio={null}
          aoAbrir={(e) => navigate(`/whatsapp?conversa=${e.conversation_id}`)}
          celular={{
            titulo: nomeDaExecucao,
            detalhe: detalheNoCelular,
            lado: (e) => <SituacaoDaExecucao e={e} />,
          }}
          // Nomes de contatos: a telemetria não lê o rótulo dos cliques aqui.
          data-via-mask
          testId="followup-execucoes"
        />
      )}
    </section>
  );
}
