import { useState, type FormEvent } from "react";
import { Blocks, Copy } from "lucide-react";
import { toast } from "sonner";
import { Botao, BotaoIcone, Campo, Estado, Esqueleto, Recolhivel, type TomEstado } from "@/components/via";
import { Confirmar } from "@/components/settings/Confirmar";
import { IntegrationCard, type StatusIntegracao } from "@/components/settings/IntegrationCard";
import { SegredoDoDestino } from "@/components/settings/webhooks/SegredoDoDestino";
import { useDesligarPainel, useFeedDoPainel, useGerarCodigoDoPainel } from "@/hooks/useFeedDoPainel";
import { usePipelines } from "@/hooks/usePipelines";
import {
  useDeleteWebhookEndpoint, useSaveWebhookEndpoint, useTestWebhookEndpoint, useWebhookEndpoints, type WebhookEndpoint,
} from "@/hooks/useWebhooks";
import { textoDoErro, textoDoErroTecnico } from "@/lib/erroNaTela";
import { quandoComHora } from "@/lib/format";
import { EVENTOS_DO_GESTOR, ehGestorDeTrafego, recusaDoGestor } from "@/lib/gestorDeTrafego";
import { CARTAO_DAS_SOLUCOES, CONECTAR_NO_PAINEL } from "@/lib/marca";
import { EnderecoParaCopiar } from "./EnderecoParaCopiar";
import { ErroDeLeitura } from "./ErroDeLeitura";
import { copiarTexto } from "./copiar";
import { s } from "./estilos";

/**
 * Configurações › Integrações › Viver de IA: as outras soluções da marca ligadas ao CRM. É por este
 * nome de cartão que elas mandam a pessoa procurar.
 *
 * O My Dashboard lê os dados com o código gerado aqui. O Gestor de Tráfego recebe cada negócio por um
 * destino dos Webhooks: aqui ele nasce com os eventos certos, e o que o Gestor pede fica à mão (o
 * segredo e o id de cada funil, que não aparecia em lugar nenhum).
 */
export function SolucoesDaMarca({ abrirPorPadrao = false }: { abrirPorPadrao?: boolean }) {
  const { data: feed } = useFeedDoPainel();
  const { data: destinos } = useWebhookEndpoints();
  const doGestor = (destinos ?? []).filter((d) => ehGestorDeTrafego(d.url));
  const { status, rotulo } = situacao(feed ?? null, doGestor);

  return (
    <IntegrationCard
      icon={Blocks}
      title={`${CARTAO_DAS_SOLUCOES}: My Dashboard e Gestor de Tráfego`}
      purpose="Os números do CRM viram painéis, e cada venda volta para o anúncio que a trouxe."
      recomendacao="opcional"
      status={status}
      statusLabel={rotulo}
      abrirPorPadrao={abrirPorPadrao}
      inteira
      testId="integration-solucoes"
    >
      <div className={s.duas}>
        <MyDashboard />
        <GestorDeTrafego />
      </div>
    </IntegrationCard>
  );
}

const falhando = (d: WebhookEndpoint) => d.is_active && d.consecutive_failures > 0;

/** O resumo no cabeçalho do cartão. Ligada é a que já conversou: gerar o código ou colar o endereço é metade do caminho. */
function situacao(feed: { last_read_at: string | null } | null, doGestor: WebhookEndpoint[]): { status: StatusIntegracao; rotulo: string } {
  const ativos = doGestor.filter((d) => d.is_active);
  if (ativos.some(falhando)) return { status: "pendente", rotulo: "O Gestor de Tráfego recusou o último envio" };
  if ((feed && !feed.last_read_at) || ativos.some((d) => !d.last_success_at)) return { status: "pendente", rotulo: "Falta terminar de ligar" };
  if (feed && ativos.length > 0) return { status: "ok", rotulo: "As duas ligadas" };
  if (feed) return { status: "ok", rotulo: "My Dashboard ligado" };
  if (ativos.length > 0) return { status: "ok", rotulo: "Gestor de Tráfego ligado" };
  return { status: "ausente", rotulo: "Nenhuma ligada" };
}

function Topo({ id, titulo, estado }: { id: string; titulo: string; estado?: { tom: TomEstado; rotulo: string } }) {
  return (
    <div className={s.topoDaParte}>
      <p id={id} className={s.subtitulo}>{titulo}</p>
      {estado ? <Estado tom={estado.tom} rotulo={estado.rotulo} tamanho="meta" /> : null}
    </div>
  );
}

function MyDashboard() {
  const { data: feed, isLoading, isError, isFetching, refetch } = useFeedDoPainel();
  const gerar = useGerarCodigoDoPainel();
  const desligar = useDesligarPainel();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [pergunta, setPergunta] = useState<"trocar" | "desligar" | null>(null);

  // O código aparece na hora: só a falha avisa, e relança para a pergunta ficar aberta.
  const gerarCodigo = async () => {
    try {
      setCodigo(await gerar.mutateAsync());
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível gerar o código. Tente de novo."));
      throw e;
    }
  };
  const desligarPainel = async () => {
    try {
      await desligar.mutateAsync();
      setCodigo(null);
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível desligar. Tente de novo."));
      throw e;
    }
  };

  const estado = !feed
    ? undefined
    : feed.last_read_at
      ? { tom: "sucesso" as const, rotulo: `Ligado. Última leitura: ${quandoComHora(feed.last_read_at)}` }
      : { tom: "neutro" as const, rotulo: "Falta colar o código no My Dashboard" };

  return (
    <section className={s.parte} aria-labelledby="solucoes-painel" data-testid="solucoes-painel">
      <Topo id="solucoes-painel" titulo="My Dashboard" estado={estado} />
      <p className={s.texto}>Monte painéis com negócios, contatos, atividades, conversas, reuniões e ligações do CRM.</p>
      {isLoading ? (
        <Esqueleto forma="bloco" altura={36} rotulo="Carregando o My Dashboard" />
      ) : isError && feed === undefined ? (
        <ErroDeLeitura titulo="Não foi possível conferir o My Dashboard" tentando={isFetching} aoTentarDeNovo={() => void refetch()} />
      ) : (
        <>
          {feed && codigo ? (
            <EnderecoParaCopiar
              id="solucoes-painel-codigo"
              rotulo="Código de conexão"
              valor={codigo}
              dica={`Copie agora: ele não aparece de novo. No My Dashboard, abra Nova fonte › ${CONECTAR_NO_PAINEL} e cole.`}
              copiado="Código copiado. Cole no My Dashboard."
              testId="solucoes-painel-codigo"
            />
          ) : null}
          <div className={s.acoes}>
            {feed ? (
              <>
                <Botao variante="contorno" tamanho="compacto" onClick={() => setPergunta("trocar")} data-testid="solucoes-painel-trocar">
                  Gerar código novo
                </Botao>
                <Botao variante="discreto" tamanho="compacto" onClick={() => setPergunta("desligar")} data-testid="solucoes-painel-desligar">
                  Desligar
                </Botao>
              </>
            ) : (
              <Botao
                variante="contorno"
                tamanho="compacto"
                carregando={gerar.isPending}
                onClick={() => void gerarCodigo().catch(() => undefined)}
                data-testid="solucoes-painel-gerar"
              >
                Gerar código
              </Botao>
            )}
          </div>
        </>
      )}
      <p className={s.nota}>Só leitura. Telefone, e-mail, o texto das conversas e as chaves daqui nunca saem.</p>

      <Confirmar
        aberto={pergunta !== null}
        titulo={pergunta === "desligar" ? "Desligar o My Dashboard?" : "Gerar um código novo?"}
        descricao={
          pergunta === "desligar"
            ? "Ele deixa de receber os dados do CRM até você gerar um código novo e colar lá."
            : "O código de hoje para de valer na hora, e o My Dashboard só volta a atualizar depois que você colar o novo lá."
        }
        acao={pergunta === "desligar" ? "Desligar" : "Gerar código novo"}
        aoConfirmar={pergunta === "desligar" ? desligarPainel : gerarCodigo}
        aoFechar={() => setPergunta(null)}
        testId="solucoes-painel-confirmar"
      />
    </section>
  );
}

function GestorDeTrafego() {
  const { data: destinos, isLoading, isError, isFetching, refetch } = useWebhookEndpoints();
  const doGestor = (destinos ?? []).filter((d) => ehGestorDeTrafego(d.url));

  return (
    <section className={s.parte} aria-labelledby="solucoes-gestor" data-testid="solucoes-gestor">
      <Topo id="solucoes-gestor" titulo="Gestor de Tráfego" estado={doGestor.length === 1 ? estadoDoGestor(doGestor[0]) : undefined} />
      <p className={s.texto}>
        Mostre quais campanhas e anúncios viraram venda, e quanto cada um trouxe.
        {destinos && doGestor.length === 0 ? " No Gestor, abra Integrações › FlowCRM, copie a URL de entrada e cole aqui." : null}
      </p>
      {isLoading ? (
        <Esqueleto forma="bloco" altura={36} rotulo="Carregando o Gestor de Tráfego" />
      ) : isError && destinos === undefined ? (
        <ErroDeLeitura titulo="Não foi possível conferir o Gestor de Tráfego" tentando={isFetching} aoTentarDeNovo={() => void refetch()} />
      ) : doGestor.length === 0 ? (
        <LigarGestor />
      ) : (
        doGestor.map((d) => <GestorLigado key={d.id} destino={d} comNome={doGestor.length > 1} />)
      )}
    </section>
  );
}

function estadoDoGestor(d: WebhookEndpoint): { tom: TomEstado; rotulo: string } {
  if (!d.is_active) return { tom: "neutro", rotulo: "Desativado em Webhooks" };
  if (falhando(d)) return { tom: "atencao", rotulo: "O Gestor recusou o último envio" };
  if (!d.last_success_at) return { tom: "neutro", rotulo: "Faltam os passos no Gestor" };
  return { tom: "sucesso", rotulo: `Ligado. Último envio: ${quandoComHora(d.last_success_at)}` };
}

function LigarGestor() {
  const salvar = useSaveWebhookEndpoint();
  const [url, setUrl] = useState("");
  const [erro, setErro] = useState<string>();

  const ligar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (salvar.isPending) return;
    if (!ehGestorDeTrafego(url)) {
      setErro("Este não é o endereço do Gestor. Copie a URL de entrada de lá, inteira.");
      return;
    }
    try {
      await salvar.mutateAsync({ name: "Gestor de Tráfego", url, events: [...EVENTOS_DO_GESTOR], format: "flowcrm", is_active: true });
    } catch (e) {
      toast.error(textoDoErroTecnico(e, "Não foi possível ligar o Gestor. Tente de novo."));
    }
  };

  return (
    <form className={s.campoComAcao} onSubmit={ligar} noValidate>
      <Campo
        id="solucoes-gestor-url"
        rotulo="URL de entrada"
        type="url"
        inputMode="url"
        placeholder="https://..."
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setErro(undefined);
        }}
        erro={erro}
        data-testid="solucoes-gestor-url"
      />
      <Botao type="submit" variante="contorno" carregando={salvar.isPending} disabled={!url.trim()} data-testid="solucoes-gestor-ligar">
        Ligar
      </Botao>
    </form>
  );
}

function GestorLigado({ destino, comNome }: { destino: WebhookEndpoint; comNome: boolean }) {
  const testar = useTestWebhookEndpoint();
  const excluir = useDeleteWebhookEndpoint();
  const { data: funis } = usePipelines();
  const [desligando, setDesligando] = useState(false);
  // Quem volta com tudo ligado não precisa reler os passos. Decide ao abrir: o teste que passa agora não esconde o passo dos funis.
  const [jaLigado] = useState(() => !!destino.last_success_at && !falhando(destino));

  const enviarTeste = async () => {
    try {
      await testar.mutateAsync(destino.id);
      toast.success("O Gestor recebeu o teste.");
    } catch (e) {
      toast.error(recusaDoGestor(e) ?? textoDoErroTecnico(e, "O Gestor não aceitou o teste. Tente de novo."));
    }
  };
  const desligar = async () => {
    try {
      await excluir.mutateAsync(destino.id);
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível desligar. Tente de novo."));
      throw e;
    }
  };

  const passos = (
    <ol className={s.passos}>
      <li>
        <p className={s.texto}>No Gestor, cole este segredo e clique em Colar segredo do parceiro.</p>
        <SegredoDoDestino destino={destino} soCopiar />
      </li>
      <li>
        <p className={s.texto}>
          Se ele mostrar Vínculos, ligue o id de cada funil ao cliente dele. Sem o vínculo, a venda não entra em nenhuma campanha.
        </p>
        <ul className={s.ids} aria-label="Id de cada funil">
          {(funis ?? []).map((f) => (
            <li key={f.id}>
              <span>{f.name}</span>
              <code>{f.id}</code>
              <BotaoIcone
                rotulo={`Copiar o id do funil ${f.name}`}
                variante="discreto"
                tamanho="compacto"
                icone={<Copy size={18} strokeWidth={1.5} />}
                onClick={() => void copiarTexto(f.id, `Id do funil ${f.name} copiado.`)}
              />
            </li>
          ))}
        </ul>
      </li>
    </ol>
  );

  return (
    <div className={s.parte} data-testid="solucoes-gestor-ligado">
      {comNome ? (
        <div className={s.topoDaParte}>
          <p className={s.subtitulo}>{destino.name}</p>
          <Estado {...estadoDoGestor(destino)} tamanho="meta" />
        </div>
      ) : null}
      {jaLigado ? <Recolhivel titulo="Segredo e id dos funis" superficie="nenhuma">{passos}</Recolhivel> : passos}
      <div className={s.acoes}>
        <Botao variante="contorno" tamanho="compacto" carregando={testar.isPending} onClick={() => void enviarTeste()} data-testid="solucoes-gestor-testar">
          Testar
        </Botao>
        <Botao variante="discreto" tamanho="compacto" onClick={() => setDesligando(true)} data-testid="solucoes-gestor-desligar">
          Desligar
        </Botao>
      </div>
      <Confirmar
        aberto={desligando}
        titulo="Desligar o Gestor de Tráfego?"
        descricao="As próximas vendas deixam de chegar lá, e o histórico dos envios deste endereço é apagado daqui. O que o Gestor já recebeu continua com ele."
        acao="Desligar"
        aoConfirmar={desligar}
        aoFechar={() => setDesligando(false)}
        testId="solucoes-gestor-confirmar"
      />
    </div>
  );
}
