import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Ban, CircleX, Pause, Play, Plus, Send, Trash2 } from "lucide-react";
import {
  Aviso, Botao, BotaoLink, CartaoTopo, Esqueleto, EstadoVazio, Segmentado, Tabela, type ColunaDaTabela,
} from "@/components/via";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MenuDaLinha } from "@/components/listas/MenuDaLinha";
import { Confirmar } from "@/components/settings/Confirmar";
import { CampaignDrawer } from "@/components/campaigns/CampaignDrawer";
import { CampaignFormDialog } from "@/components/campaigns/CampaignFormDialog";
import { EstadoDaCampanha } from "@/components/campaigns/EstadoDaCampanha";
import { TemplatesTab } from "@/components/campaigns/TemplatesTab";
import { ICONE_MENU, s } from "@/components/campaigns/estilos";
import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import { PROVIDER_LABEL, type CampaignProvider } from "@/lib/campaign-channels";
import { rotuloDaConta } from "@/hooks/useChannelAccounts";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";
import {
  useCampaigns, useCancelCampaign, useDeleteCampaign, usePauseCampaign, useSendCampaign, type Campaign,
} from "@/hooks/useCampaigns";
import { useResultadoNaLista, type Salvo } from "@/hooks/useResultadoNaLista";
import { quandoComHora } from "@/lib/format";
import { textoDoErro } from "@/lib/erroNaTela";

type Parte = "campaigns" | "templates";

/** As partes, com o valor de `?tab=` de hoje (a IA › Abordagem ativa e o envio de modelo levam aos modelos). */
const PARTES = [
  { valor: "campaigns", rotulo: "Campanhas", testId: "campanhas-parte-campanhas" },
  { valor: "templates", rotulo: "Modelos", testId: "campanhas-parte-modelos" },
] as const;

const podeDisparar = (c: Campaign) => c.status === "draft" || c.status === "scheduled";
/** O rascunho não tem o que cancelar: ele só sai se alguém disparar. */
const podeCancelar = (c: Campaign) => c.status === "scheduled" || c.status === "sending" || c.status === "paused";
const jaComecou = (c: Campaign | null) => c?.status === "sending" || c?.status === "paused";
const chaveDaCampanha = (c: Campaign) => c.id;
const destinatarios = (n: number) => (n === 1 ? "1 destinatário" : `${n.toLocaleString("pt-BR")} destinatários`);
const mensagemDoErro = (e: unknown) => textoDoErro(e, "Tente de novo em instantes.");

/** A lista não tem filtro: a campanha criada só fica fora se a consulta não a trouxe. */
function avisoDaCampanha() {
  return "Campanha criada.";
}

export default function CampaignsPage() {
  const [params, setParams] = useSearchParams();
  const parte: Parte = params.get("tab") === "templates" ? "templates" : "campaigns";
  const trocarParte = (valor: Parte) => {
    const proximos = new URLSearchParams(params);
    if (valor === "templates") proximos.set("tab", "templates");
    else proximos.delete("tab");
    setParams(proximos, { replace: true });
  };

  const { data: setup, isLoading: loadingSetup, error: erroDoCanal, refetch: lerCanalDeNovo } = useWhatsAppSetup();
  const { data: campaigns, isLoading, dataUpdatedAt, error: erroDaLista, refetch: lerListaDeNovo } = useCampaigns();
  const sendCampaign = useSendCampaign();
  const pausarCampanha = usePauseCampaign();
  const cancelCampaign = useCancelCampaign();
  const excluirCampanha = useDeleteCampaign();
  const [formOpen, setFormOpen] = useState(false);
  const [disparando, setDisparando] = useState<Campaign | null>(null);
  const [cancelando, setCancelando] = useState<Campaign | null>(null);
  const [excluindo, setExcluindo] = useState<Campaign | null>(null);

  const lista = campaigns ?? [];
  const semCampanhas = !isLoading && campaigns?.length === 0;
  // Depois de criar: a linha nova brilha e vem para a vista, sem aviso.
  const { marcar, destaque } = useResultadoNaLista({
    todos: campaigns,
    versao: dataUpdatedAt,
    visiveis: lista,
    chave: chaveDaCampanha,
    avisoSeEscondido: avisoDaCampanha,
  });

  // A gaveta fica no endereço: o aviso "Campanha pausada" abre direto nela.
  const aberta = lista.find((c) => c.id === params.get("campanha")) ?? null;
  const abrir = (id: string | null) => {
    const proximos = new URLSearchParams(params);
    if (id) proximos.set("campanha", id);
    else proximos.delete("campanha");
    setParams(proximos, { replace: true });
  };

  // Conta oficial ligada, seja ou não a principal: quem atende pela Evolution pode ter o
  // Zernio só para campanhas. Sem nenhuma, quem já fez campanhas continua vendo a lista.
  const contas = setup?.contasAtivas ?? [];
  const semOndeEnviar = !setup?.temProvedorOficial && !erroDaLista && lista.length === 0;

  if (loadingSetup || (semOndeEnviar && isLoading && !erroDoCanal)) {
    return (
      <div className={s.pilha} role="status">
        <span className="sr-only">Carregando as campanhas</span>
        <Esqueleto forma="bloco" altura={40} raio="item" />
        <Esqueleto forma="bloco" altura={160} raio="item" />
      </div>
    );
  }

  // Sem ler os canais não dá para saber se há provedor oficial: sem isso a falha virava o
  // bloqueio, que manda configurar um canal que pode já estar pronto.
  if (erroDoCanal && !setup) {
    return (
      <div data-testid="error-state">
        <Aviso
          tom="erro"
          titulo="Não foi possível carregar os canais"
          acao={
            <Botao variante="contorno" tamanho="compacto" onClick={() => lerCanalDeNovo()}>
              Tentar de novo
            </Botao>
          }
        >
          {mensagemDoErro(erroDoCanal)}
        </Aviso>
      </div>
    );
  }

  // Evolution (ou sem provedor): campanhas em massa bloqueadas. A saída é um link. Compacto
  // e sem o esboço das linhas: o bloqueio não pode parecer uma lista carregando.
  if (semOndeEnviar) {
    return (
      <div data-testid="campaigns-blocked">
        <EstadoVazio
          compacto
          icone={<Ban size={20} strokeWidth={1.5} />}
          oQueFalta="Campanhas exigem um provedor oficial"
          porQueImporta="O envio em massa só é permitido pela plataforma oficial do WhatsApp. A Evolution API conecta um número comum, que pode ser bloqueado por spam. Por isso as campanhas ficam fora nesse modo."
          acao={
            <BotaoLink
              to="/settings/canais"
              variante="contorno"
              iconeDepois={<ArrowRight size={18} strokeWidth={1.5} />}
              data-testid="campaigns-blocked-link"
            >
              Configurar canais
            </BotaoLink>
          }
        />
      </div>
    );
  }

  // Sem aviso de sucesso: a situação da linha muda na lista. O erro avisa, e quem chamou decide
  // se a pergunta fica aberta.
  const tentar = async (acao: Promise<void>, padrao: string) => {
    try {
      await acao;
    } catch (error) {
      toast.error(textoDoErro(error, padrao));
      throw error;
    }
  };
  const semRelancar = (acao: Promise<void>) => void acao.catch(() => undefined);

  const disparar = async () => {
    if (disparando) await tentar(sendCampaign.mutateAsync(disparando.id), "Não foi possível disparar a campanha. Tente de novo.");
  };
  const cancelar = async () => {
    if (cancelando) await tentar(cancelCampaign.mutateAsync(cancelando.id), "Não foi possível cancelar a campanha. Tente de novo.");
  };
  const excluir = async () => {
    if (excluindo) await tentar(excluirCampanha.mutateAsync(excluindo.id), "Não foi possível excluir a campanha. Tente de novo.");
  };

  // O que a situação pede fica à vista (no "..." se escondia). Disparar pergunta antes; pausar
  // e continuar valem na hora, porque um desfaz o outro.
  const botaoDaVez = (c: Campaign) => {
    if (podeDisparar(c)) {
      return (
        <Botao
          variante="contorno"
          tamanho="compacto"
          icone={<Send size={18} strokeWidth={1.5} />}
          onClick={() => setDisparando(c)}
          disabled={sendCampaign.isPending}
          aria-label={`Disparar a campanha ${c.name}`}
          data-testid="campanha-disparar"
        >
          Disparar
        </Botao>
      );
    }
    if (!jaComecou(c)) return null;
    const parada = c.status === "paused";
    const acao = parada ? sendCampaign : pausarCampanha;
    return (
      <Botao
        variante="contorno"
        tamanho="compacto"
        icone={parada ? <Play size={18} strokeWidth={1.5} /> : <Pause size={18} strokeWidth={1.5} />}
        onClick={() => semRelancar(tentar(acao.mutateAsync(c.id), `Não foi possível ${parada ? "continuar" : "pausar"} a campanha. Tente de novo.`))}
        carregando={acao.isPending && acao.variables === c.id}
        aria-label={`${parada ? "Continuar" : "Pausar"} a campanha ${c.name}`}
        data-testid={parada ? "campanha-continuar" : "campanha-pausar"}
      >
        {parada ? "Continuar" : "Pausar"}
      </Botao>
    );
  };
  const nomeDaConta = (c: Campaign) => {
    const conta = contas.find((x) => x.id === c.channel_account_id);
    return conta ? rotuloDaConta(conta) : PROVIDER_LABEL[c.provider as CampaignProvider] ?? c.provider;
  };

  const colunas: ColunaDaTabela<Campaign>[] = [
    {
      id: "nome",
      titulo: "Nome",
      principal: true,
      celula: (c) => <span className={s.celulaTitulo}>{c.name}</span>,
    },
    {
      id: "canal",
      titulo: "Canal",
      celula: (c) => {
        const { label, Icon } = channelMeta(c.channel);
        return (
          <span className={s.celulaDupla}>
            <span className={s.canal}>
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              {label}
            </span>
            <span className={s.celulaApoio}>{nomeDaConta(c)}</span>
          </span>
        );
      },
    },
    { id: "estado", titulo: "Situação", celula: (c) => <EstadoDaCampanha status={c.status} /> },
    { id: "destinatarios", titulo: "Destinatários", numero: true, celula: (c) => c.total_recipients.toLocaleString("pt-BR") },
    { id: "enviadas", titulo: "Enviadas", numero: true, celula: (c) => c.sent_count.toLocaleString("pt-BR") },
    {
      id: "agendamento",
      titulo: "Envio",
      esconderAbaixoDe: 1280,
      celula: (c) => quandoComHora(c.started_at ?? c.scheduled_at) || "Manual",
    },
    {
      id: "disparar",
      titulo: "Disparar",
      tituloOculto: true,
      interativa: true,
      celula: botaoDaVez,
    },
  ];

  const vazio = (
    <EstadoVazio
      forma="tabela"
      nivelTitulo={3}
      icone={<Send size={20} strokeWidth={1.5} />}
      oQueFalta="Nenhuma campanha ainda"
      porQueImporta="Uma campanha manda a mesma mensagem para muitos contatos de uma vez."
      acao={
        <Botao icone={<Plus size={18} strokeWidth={1.75} />} onClick={() => setFormOpen(true)}>
          Criar a primeira campanha
        </Botao>
      }
    />
  );

  return (
    <div className={s.pilha} data-testid="settings-campanhas">
      <Segmentado<Parte>
        rotulo="Partes das campanhas"
        opcoes={PARTES}
        valor={parte}
        aoMudar={trocarParte}
        className={s.seletor}
        testId="campanhas-partes"
      />

      {parte === "templates" ? (
        <TemplatesTab />
      ) : (
        <section className={s.secao} aria-labelledby="campanhas-lista-titulo" data-testid="campanhas-lista">
          {/* "Suas campanhas": o h1 da página e a opção do seletor já dizem "Campanhas". */}
          <CartaoTopo
            id="campanhas-lista-titulo"
            titulo="Suas campanhas"
            apoio="A mensagem só sai quando você dispara, ou no horário agendado."
            acao={
              // Com a lista vazia, a ação principal é a do aviso "Nenhuma campanha ainda".
              <Botao
                tamanho="compacto"
                variante={semCampanhas ? "contorno" : "principal"}
                icone={<Plus size={18} strokeWidth={1.75} />}
                onClick={() => setFormOpen(true)}
                data-testid="campanha-nova"
              >
                Nova campanha
              </Botao>
            }
          />
          {erroDaLista && !campaigns ? (
            // Sem isso a falha virava "Nenhuma campanha ainda".
            <div data-testid="error-state">
              <Aviso
                tom="erro"
                titulo="Não foi possível carregar as campanhas"
                acao={
                  <Botao variante="contorno" tamanho="compacto" onClick={() => lerListaDeNovo()}>
                    Tentar de novo
                  </Botao>
                }
              >
                {mensagemDoErro(erroDaLista)}
              </Aviso>
            </div>
          ) : (
            <Tabela<Campaign>
              rotulo="Campanhas"
              linhas={lista}
              chave={chaveDaCampanha}
              colunas={colunas}
              carregando={isLoading}
              destaque={destaque}
              vazio={vazio}
              aoAbrir={(c) => abrir(c.id)}
              acoes={(c) => (
                <MenuDaLinha rotulo={`Ações para ${c.name}`} testId="campanha-acoes">
                  {podeCancelar(c) && (
                    <DropdownMenuItem onSelect={() => setCancelando(c)}>
                      <CircleX className={ICONE_MENU} strokeWidth={1.5} />
                      Cancelar campanha
                    </DropdownMenuItem>
                  )}
                  {c.status !== "sending" && (
                    <DropdownMenuItem onSelect={() => setExcluindo(c)}>
                      <Trash2 className={ICONE_MENU} strokeWidth={1.5} />
                      Excluir campanha
                    </DropdownMenuItem>
                  )}
                </MenuDaLinha>
              )}
              celular={{
                titulo: (c) => c.name,
                detalhe: (c) => `${channelMeta(c.channel).label} · ${destinatarios(c.total_recipients)}`,
                // No celular a situação e a ação ficam empilhadas no lado do item.
                lado: (c) => (
                  <span className={s.ladoDaLinha}>
                    <EstadoDaCampanha status={c.status} />
                    {botaoDaVez(c)}
                  </span>
                ),
              }}
              atributosDaLinha={() => ({ "data-testid": "campanha-linha" })}
            />
          )}
        </section>
      )}

      <CampaignFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        contas={contas}
        aoSalvar={(salvo: Salvo) => marcar(salvo)}
      />
      <CampaignDrawer campanha={aberta} por={nomeDaConta} acao={botaoDaVez} aoFechar={() => abrir(null)} />

      <Confirmar
        aberto={!!disparando}
        titulo={disparando ? `Disparar a campanha ${disparando.name}?` : "Disparar a campanha?"}
        descricao={
          disparando
            ? `A mensagem começa a sair agora para ${destinatarios(disparando.total_recipients)}. Dá para pausar no meio, mas o que já saiu não volta.`
            : null
        }
        acao="Disparar"
        aoConfirmar={disparar}
        aoFechar={() => setDisparando(null)}
        testId="campanha-disparar-confirmar"
      />

      <Confirmar
        aberto={!!cancelando}
        titulo={cancelando ? `Cancelar a campanha ${cancelando.name}?` : "Cancelar a campanha?"}
        descricao={
          jaComecou(cancelando)
            ? "Quem ainda não recebeu não vai receber mais. O que já saiu não volta."
            : "Ela não será enviada, nem no horário agendado. Para mandar depois, crie outra campanha."
        }
        acao="Cancelar campanha"
        aoConfirmar={cancelar}
        aoFechar={() => setCancelando(null)}
        testId="campanha-cancelar-confirmar"
      />

      <Confirmar
        aberto={!!excluindo}
        titulo={excluindo ? `Excluir a campanha ${excluindo.name}?` : "Excluir a campanha?"}
        descricao={
          excluindo?.started_at
            ? "O resultado dela some junto. As mensagens que já saíram continuam nas conversas."
            : "Ela ainda não foi enviada e não vai mais sair."
        }
        acao="Excluir campanha"
        aoConfirmar={excluir}
        aoFechar={() => setExcluindo(null)}
        testId="campanha-excluir-confirmar"
      />
    </div>
  );
}
