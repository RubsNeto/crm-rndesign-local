import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, RotateCw } from "lucide-react";
import {
  Aviso, Botao, BotaoIcone, BotaoLink, Campo, Cartao, CartaoTopo, Esqueleto, EstadoVazio, Opcoes,
} from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import { useSetDistribution, useWhatsAppSetup, type DistributionMode } from "@/hooks/useWhatsAppConfig";
import {
  useChannelDistribution, useDeleteChannelDistribution, useSaveChannelDistribution,
} from "@/hooks/useAgentLoad";
import { useRegrasDaEquipe, type DistribuicaoDeLeads } from "@/hooks/useRegrasDaEquipe";
import { Escolha } from "./Escolha";
import { CANAIS_DO_ZERNIO, MODOS_DE_DISTRIBUICAO, modoNaTela, s, type ModoNaTela } from "./estilos";
import { textoDoErro } from "@/lib/erroNaTela";

const AVISO_DAS_REGRAS: Record<Exclude<DistribuicaoDeLeads, "fila">, string> = {
  rodizio: "Cada cliente novo já chega com um vendedor, em rodízio.",
  gestor: "O gerente escolhe quem atende cada cliente novo.",
};

/**
 * A regra geral: quem recebe a conversa nova e o tempo até o aviso de sem resposta. Com o
 * rodízio de clientes ou o gerente ligado (Usuários › Regras da equipe), quem manda é lá: o
 * modo daqui não teria efeito e some.
 */
function RegraGeral({ distribuicao }: { distribuicao: DistribuicaoDeLeads }) {
  const { data: setup, isLoading } = useWhatsAppSetup();
  const save = useSetDistribution();
  const [mode, setMode] = useState<ModoNaTela>("open_queue");
  const [timeout, setTimeoutMin] = useState(5);

  useEffect(() => {
    if (setup?.config) {
      setMode(modoNaTela(setup.config.distribution_mode as DistributionMode));
      setTimeoutMin(setup.config.offline_timeout_minutes ?? 5);
    }
  }, [setup?.config]);

  // Um formulário que só salva: o aviso de sucesso fica (nada na tela mostra que gravou).
  const handleSave = async () => {
    try {
      await save.mutateAsync({ distribution_mode: mode, offline_timeout_minutes: timeout });
      toast.success("Distribuição atualizada.");
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível salvar. Tente de novo."));
    }
  };

  return (
    <Cartao ariaLabelledby="distribuicao-titulo" data-testid="canais-distribuicao">
      <CartaoTopo
        id="distribuicao-titulo"
        titulo="Distribuição das conversas"
        apoio="Quem recebe cada conversa nova. A de um cliente que já tem responsável vai direto para ele."
      />
      {isLoading ? (
        <Esqueleto forma="bloco" altura={224} rotulo="Carregando a distribuição" />
      ) : (
        <>
          {distribuicao === "fila" ? (
            <div className={s.escolha}>
              <p id="distribuicao-modo-rotulo" className={s.rotulo}>Modo de distribuição</p>
              <Opcoes<ModoNaTela>
                rotuladoPor="distribuicao-modo-rotulo"
                valor={mode}
                aoMudar={setMode}
                opcoes={MODOS_DE_DISTRIBUICAO}
                testId="distribution-mode"
              />
            </div>
          ) : (
            <Aviso
              tom="info"
              acao={
                <BotaoLink variante="contorno" tamanho="compacto" to="/settings/team">
                  Regras da equipe
                </BotaoLink>
              }
            >
              {AVISO_DAS_REGRAS[distribuicao]}
            </Aviso>
          )}
          <Campo
            id="offline_timeout"
            rotulo="Avisar depois de quantos minutos sem resposta"
            dica="O aviso vai para quem atende a conversa. Sem ninguém nela, vai para os administradores."
            type="number"
            min={1}
            max={120}
            largura="curta"
            value={timeout}
            onChange={(e) => setTimeoutMin(Math.max(1, Number(e.target.value) || 1))}
          />
          <div className={s.botoes}>
            <Botao onClick={handleSave} carregando={save.isPending} data-testid="distribution-save">
              Salvar distribuição
            </Botao>
          </div>
        </>
      )}
    </Cartao>
  );
}

type Regra = { distribution_mode: DistributionMode; offline_timeout_minutes: number; max_conversations_per_agent: number | null };

/**
 * Regras por canal. Sem linha para um canal, vale a regra geral: é assim que
 * pick_agent_for_channel resolve no banco.
 */
function RegrasPorCanal({ distribuicao }: { distribuicao: DistribuicaoDeLeads }) {
  const { data: configs, isLoading } = useChannelDistribution();
  const save = useSaveChannelDistribution();
  const remove = useDeleteChannelDistribution();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({
    channel: CANAIS_DO_ZERNIO[0],
    distribution_mode: "open_queue" as ModoNaTela,
    offline_timeout_minutes: 30,
    max: "",
  });

  // O canal que vai voltar à regra geral: pergunta antes, porque o limite dele se perde.
  const [voltando, setVoltando] = useState<string | null>(null);

  const lista = configs ?? [];
  const configured = new Set(lista.map((c) => c.channel));
  const remaining = CANAIS_DO_ZERNIO.filter((ch) => !configured.has(ch));

  /**
   * `avisar`: o campo de número salva ao sair dele e nada na tela confirma, então avisa.
   * O modo trocado e a regra nova aparecem na hora na lista: sem aviso.
   */
  const persist = async (channel: string, patch: Partial<Regra>, current?: Regra, avisar = true) => {
    try {
      await save.mutateAsync({
        channel,
        distribution_mode: patch.distribution_mode ?? current?.distribution_mode ?? "open_queue",
        offline_timeout_minutes: patch.offline_timeout_minutes ?? current?.offline_timeout_minutes ?? 30,
        max_conversations_per_agent:
          patch.max_conversations_per_agent !== undefined
            ? patch.max_conversations_per_agent
            : current?.max_conversations_per_agent ?? null,
      });
      if (avisar) toast.success("Distribuição do canal atualizada.");
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível salvar. Tente de novo."));
    }
  };

  const voltarAoGeral = (channel: string) =>
    remove.mutate(channel, {
      onError: (error) => toast.error(textoDoErro(error, "Não foi possível tirar a regra. Tente de novo.")),
    });

  const confirmarVolta = () => {
    const channel = voltando;
    setVoltando(null);
    if (channel) voltarAoGeral(channel);
  };

  const abrirNova = () => {
    setDraft({ ...draft, channel: remaining[0] });
    setAdding(true);
  };

  return (
    <Cartao ariaLabelledby="regras-canal-titulo" data-testid="canais-regras-por-canal">
      <CartaoTopo
        id="regras-canal-titulo"
        titulo="Regras por canal"
        apoio={
          distribuicao === "fila"
            ? "Um canal pode ter o próprio modo e um limite de conversas por atendente. Quem bate o limite sai do rodízio e a conversa espera na fila. Canal fora desta lista segue a regra geral."
            : `${AVISO_DAS_REGRAS[distribuicao]} Por isso, aqui só valem os minutos do aviso.`
        }
        acao={
          !adding && remaining.length > 0 ? (
            <Botao
              variante="contorno"
              tamanho="compacto"
              icone={<Plus size={18} strokeWidth={1.5} />}
              onClick={abrirNova}
              data-testid="regra-canal-nova"
            >
              Nova regra
            </Botao>
          ) : null
        }
      />

      {isLoading ? (
        <Esqueleto forma="bloco" altura={96} rotulo="Carregando as regras por canal" />
      ) : lista.length === 0 ? (
        !adding && (
          <EstadoVazio
            compacto
            nivelTitulo={3}
            oQueFalta="Nenhuma regra por canal"
            porQueImporta="Todos os canais seguem a regra geral acima."
            acao={null}
          />
        )
      ) : (
        // Lista própria, não a Tabela do kit: cada linha tem seletor, campos e botão, que a
        // lista do celular da Tabela (título, detalhe e um lado) não comporta.
        <ul className={s.lista} aria-label="Regras por canal">
          {lista.map((c) => {
            const { label, Icon } = channelMeta(c.channel);
            return (
              <li key={c.id} className={s.regra} data-testid="regra-canal">
                <span className={s.regraCanal}>
                  <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                  {label}
                </span>
                <Escolha id={`regra-${c.channel}-modo`} rotulo="Modo">
                  <Select
                    value={modoNaTela(c.distribution_mode)}
                    onValueChange={(v) => persist(c.channel, { distribution_mode: v as ModoNaTela }, c, false)}
                  >
                    <SelectTrigger id={`regra-${c.channel}-modo`} className={classesCampo.gatilho} aria-label={`Modo de ${label}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MODOS_DE_DISTRIBUICAO.map((d) => (
                        <SelectItem key={d.valor} value={d.valor}>{d.rotulo}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Escolha>
                <Campo
                  id={`regra-${c.channel}-minutos`}
                  rotulo="Avisar após (min)"
                  type="number"
                  min={1}
                  defaultValue={c.offline_timeout_minutes}
                  onBlur={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    if (v !== c.offline_timeout_minutes) persist(c.channel, { offline_timeout_minutes: v }, c);
                  }}
                />
                <Campo
                  id={`regra-${c.channel}-maximo`}
                  rotulo="Máximo por atendente"
                  type="number"
                  min={1}
                  placeholder="Sem limite"
                  defaultValue={c.max_conversations_per_agent ?? ""}
                  onBlur={(e) => {
                    const raw = e.target.value.trim();
                    const v = raw === "" ? null : Math.max(1, Number(raw) || 1);
                    if (v !== c.max_conversations_per_agent) persist(c.channel, { max_conversations_per_agent: v }, c);
                  }}
                />
                <BotaoIcone
                  rotulo={`Voltar ${label} à regra geral`}
                  variante="discreto"
                  icone={<RotateCw size={20} strokeWidth={1.5} />}
                  onClick={() => setVoltando(c.channel)}
                  disabled={remove.isPending}
                  data-testid="regra-canal-remover"
                />
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={!!voltando} onOpenChange={(aberto) => !aberto && setVoltando(null)}>
        <AlertDialogContent data-testid="regra-canal-voltar-confirmar">
          <AlertDialogHeader>
            <AlertDialogTitle>{voltando ? `Voltar o ${channelMeta(voltando).label} à regra geral?` : null}</AlertDialogTitle>
            <AlertDialogDescription>O limite deste canal se perde.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmarVolta} data-testid="regra-canal-voltar-sim">
              Usar a regra geral
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {adding && (
        <Cartao tom="canvas" recheio="compacto" ariaLabel="Nova regra por canal" data-testid="regra-canal-form">
          <div className={s.novaRegra}>
            <Escolha id="regra-nova-canal" rotulo="Canal">
              <Select value={draft.channel} onValueChange={(v) => setDraft({ ...draft, channel: v })}>
                <SelectTrigger id="regra-nova-canal" className={classesCampo.gatilho} aria-label="Canal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {remaining.map((ch) => (
                    <SelectItem key={ch} value={ch}>{channelMeta(ch).label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Escolha>
            <Escolha id="regra-nova-modo" rotulo="Modo">
              <Select
                value={draft.distribution_mode}
                onValueChange={(v) => setDraft({ ...draft, distribution_mode: v as ModoNaTela })}
              >
                <SelectTrigger id="regra-nova-modo" className={classesCampo.gatilho} aria-label="Modo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODOS_DE_DISTRIBUICAO.map((d) => <SelectItem key={d.valor} value={d.valor}>{d.rotulo}</SelectItem>)}
                </SelectContent>
              </Select>
            </Escolha>
            <Campo
              id="regra-nova-maximo"
              rotulo="Máximo por atendente"
              type="number"
              min={1}
              placeholder="Sem limite"
              value={draft.max}
              onChange={(e) => setDraft({ ...draft, max: e.target.value })}
            />
          </div>
          <div className={s.botoes}>
            <Botao
              tamanho="compacto"
              carregando={save.isPending}
              onClick={async () => {
                await persist(
                  draft.channel,
                  {
                    distribution_mode: draft.distribution_mode,
                    offline_timeout_minutes: draft.offline_timeout_minutes,
                    max_conversations_per_agent: draft.max.trim() === "" ? null : Number(draft.max),
                  },
                  undefined,
                  false,
                );
                setAdding(false);
                setDraft({ ...draft, max: "" });
              }}
              data-testid="regra-canal-adicionar"
            >
              Adicionar regra
            </Botao>
            <Botao variante="contorno" tamanho="compacto" onClick={() => setAdding(false)}>
              Cancelar
            </Botao>
          </div>
        </Cartao>
      )}
    </Cartao>
  );
}

/** Configurações › Canais › Distribuição: a regra geral e as regras por canal. */
export function Distribuicao() {
  const { distribuicao } = useRegrasDaEquipe();
  return (
    <div className={s.pilha}>
      <RegraGeral distribuicao={distribuicao} />
      <RegrasPorCanal distribuicao={distribuicao} />
    </div>
  );
}
