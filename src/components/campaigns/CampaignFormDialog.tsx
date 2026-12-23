import { useState } from "react";
import { toast } from "sonner";
import { CircleAlert, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Logos } from "@/components/brand/Logos";
import { CampoComVariaveis } from "@/components/CampoComVariaveis";
import { Botao, BotaoLink, Campo, CampoDeEscolha } from "@/components/via";
import { classesCampo } from "@/components/via/Campo";
import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import { useTags } from "@/hooks/useTags";
import { useAudiencePreview, useCreateCampaign } from "@/hooks/useCampaigns";
import { detalheDaConta, rotuloDaConta } from "@/hooks/useChannelAccounts";
import { useMessageTemplates } from "@/hooks/useMessageTemplates";
import type { Salvo } from "@/hooks/useResultadoNaLista";
import {
  PROVIDER_LABEL, canaisDaCampanha, opcoesDeEnvio, requiresTemplate, todasSoRespondem,
  type CampaignChannel, type CampaignProvider, type ContaDaCampanha,
} from "@/lib/campaign-channels";
import { textoDoErro } from "@/lib/erroNaTela";
import { deInputLocal, foraDeBrasilia, limitesDoCampo } from "@/lib/horaDeBrasilia";
import { VARIAVEIS_CAMPANHA } from "@/lib/messageVars";
import { chaveDoModelo, modelosAprovados, SEM_MODELO } from "@/lib/modelosAprovados";
import { FUSO } from "@/lib/painel";
import { motivoDasVariaveis, previaDoModelo, variaveisIniciais, type VariavelDoModelo } from "@/lib/variaveisDoModelo";
import { EscolhaDoModelo } from "./EscolhaDoModelo";
import { VariaveisDoModelo } from "./VariaveisDoModelo";
import { s } from "./estilos";

const TODOS = "all";
const POR_TAG = "tag";
const PASSOS = ["Canal", "Público", "Mensagem", "Agendamento", "Revisão"] as const;

const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n.toLocaleString("pt-BR")} ${varios}`);
const dataEHora = (local: string) =>
  deInputLocal(local)?.toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }) ?? "";
/** Sem horário, a campanha fica como rascunho. */
const oQueFaltaNoHorario = (local: string): string | null => {
  if (!local) return null;
  const quando = deInputLocal(local);
  if (!quando) return "Confira a data e a hora.";
  return quando.getTime() > Date.now() ? null : "Escolha um horário que ainda não passou.";
};
/** "API Oficial (Meta) · +55 11 98765-4321". Do Zernio, só o nome: o código da conta não diz nada a ninguém. */
const porOndeSai = (provider: CampaignProvider, conta: ContaDaCampanha | null) => {
  const numero = conta && provider === "meta_official" ? detalheDaConta(conta) : "";
  return numero && numero !== rotuloDaConta(conta!) ? `${PROVIDER_LABEL[provider]} · ${numero}` : PROVIDER_LABEL[provider];
};
/** A primeira conta do canal que pode começar conversa. */
const primeiraConta = (canal: CampaignChannel, contas: readonly ContaDaCampanha[]) =>
  opcoesDeEnvio(canal, contas).find((o) => !o.motivo)?.conta?.id ?? "";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** As contas ligadas da empresa. */
  contas: readonly ContaDaCampanha[];
  /**
   * Quem abriu mostra o resultado (a lista destaca a linha nova). Com ele, a janela não dá
   * aviso de sucesso; sem ele, avisa como sempre.
   */
  aoSalvar?: (salvo: Salvo) => void;
}

export function CampaignFormDialog({ open, onOpenChange, contas, aoSalvar }: Props) {
  const fechar = () => onOpenChange(false);
  const canais = canaisDaCampanha(contas);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {canais.length === 0 ? (
        <SemCanal soRespondem={todasSoRespondem(contas)} fechar={fechar} />
      ) : (
        // No celular a janela rola por dentro: o avançar fica alcançável.
        <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" data-testid="campanha-janela">
          {/* Montado só com a janela aberta: cada abertura começa do zero. */}
          <Passos contas={contas} canais={canais} fechar={fechar} aoSalvar={aoSalvar} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function SemCanal({ soRespondem, fechar }: { soRespondem: boolean; fechar: () => void }) {
  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>{soRespondem ? "Seus números só respondem" : "Nenhum canal disponível"}</DialogTitle>
        <DialogDescription>
          {soRespondem
            ? "Para disparar campanhas, escolha em Configurações › Canais qual número também começa conversas."
            : "Para disparar campanhas, conecte a API Oficial da Meta ou o Zernio em Configurações › Canais."}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter className={s.rodape} data-fim="">
        <Botao variante="contorno" onClick={fechar}>Voltar</Botao>
        <BotaoLink to="/settings/canais" onClick={fechar}>Configurar canais</BotaoLink>
      </DialogFooter>
    </DialogContent>
  );
}

function Passos({ contas, canais, fechar, aoSalvar }: {
  contas: readonly ContaDaCampanha[];
  canais: CampaignChannel[];
  fechar: () => void;
  aoSalvar?: (salvo: Salvo) => void;
}) {
  const { data: tags } = useTags();
  const criar = useCreateCampaign();
  const [passo, setPasso] = useState(0);
  const [form, setForm] = useState({
    canal: canais[0],
    contaId: primeiraConta(canais[0], contas),
    publico: TODOS,
    tagId: "",
    nome: "",
    /** A chave do modelo, SEM_MODELO ou vazio (a pessoa ainda não escolheu). */
    modelo: "",
    variaveis: [] as VariavelDoModelo[],
    mensagem: "",
    quando: "",
  });
  const mudar = (mudanca: Partial<typeof form>) => setForm((atual) => ({ ...atual, ...mudanca }));

  const opcoes = opcoesDeEnvio(form.canal, contas);
  const escolhida = opcoes.find((o) => !o.motivo && o.conta?.id === form.contaId);
  const noWhatsapp = form.canal === "whatsapp";
  const modeloObrigatorio = !!escolhida && requiresTemplate(form.canal, escolhida.provider);

  // Modelos só existem no WhatsApp, e cada número tem os dele.
  const modelos = useMessageTemplates(noWhatsapp && !!escolhida, escolhida?.conta?.id);
  const aprovados = modelosAprovados(modelos.data);
  const modelo = aprovados.find((t) => chaveDoModelo(t) === form.modelo) ?? null;
  const textoLivre = !noWhatsapp || form.modelo === SEM_MODELO;

  const porTag = form.publico === POR_TAG;
  const alcance = useAudiencePreview(form.canal, porTag ? form.tagId || null : null, passo >= 1 && (!porTag || !!form.tagId));

  const canal = channelMeta(form.canal).label;

  /** O que falta em cada passo, na ordem deles; null quando está pronto. */
  const falta: (string | null)[] = [
    escolhida ? null : "Escolha por qual conta enviar.",
    porTag && !form.tagId ? "Escolha a tag do público."
      : alcance.data === 0 ? "Nenhum contato deste público pode receber mensagem neste canal."
      : null,
    !form.nome.trim() ? "Informe o nome da campanha."
      : !textoLivre ? (modelo ? motivoDasVariaveis(form.variaveis) : "Escolha um modelo aprovado.")
      : form.mensagem.trim() ? null : "Escreva a mensagem.",
    oQueFaltaNoHorario(form.quando),
  ];
  const ultimo = passo === PASSOS.length - 1;
  // Na revisão vale tudo: o horário escolhido pode ter passado enquanto a pessoa conferia.
  const bloqueio = ultimo ? falta.find(Boolean) ?? null : falta[passo];

  const salvar = async () => {
    if (!escolhida?.conta) return;
    // Antes de gravar: a lista espera recarregar depois disto para destacar a linha.
    const desde = Date.now();
    try {
      const { id, total } = await criar.mutateAsync({
        nome: form.nome.trim(),
        mensagem: modelo ? modelo.body_text : form.mensagem.trim(),
        canal: form.canal,
        provedor: escolhida.provider,
        contaId: escolhida.conta.id,
        tagId: porTag ? form.tagId : null,
        quando: deInputLocal(form.quando)?.toISOString() ?? null,
        modelo: modelo ? { nome: modelo.name, idioma: modelo.language } : null,
        variaveis: modelo ? form.variaveis : [],
      });
      if (aoSalvar) aoSalvar({ id, criado: true, desde });
      else toast.success(`Campanha criada com ${plural(total, "destinatário", "destinatários")}.`);
      fechar();
    } catch (error) {
      toast.error(textoDoErro(error, "Não foi possível criar a campanha. Tente de novo."));
    }
  };

  const nomeDaTag = (tags ?? []).find((t) => t.id === form.tagId)?.name;
  const revisao: [string, string][] = [
    ["Nome", form.nome.trim()],
    ["Canal", canal],
    ["Enviar por", escolhida?.conta ? `${rotuloDaConta(escolhida.conta)} · ${PROVIDER_LABEL[escolhida.provider]}` : ""],
    ["Público", porTag ? `Tag: ${nomeDaTag ?? "não escolhida"}` : "Todos que o canal alcança"],
    ["Destinatários", alcance.data === undefined ? "Contando…" : alcance.data.toLocaleString("pt-BR")],
    ...(noWhatsapp ? [["Modelo", modelo ? `${modelo.name} (${modelo.language})` : "Sem modelo"] as [string, string]] : []),
    ["Envio", form.quando ? dataEHora(form.quando) : "Quando você disparar"],
  ];

  return (
    <div className={s.formulario}>
      <DialogHeader>
        <DialogTitle>Nova campanha</DialogTitle>
        <DialogDescription>
          Passo {passo + 1} de {PASSOS.length}: {PASSOS[passo]}
        </DialogDescription>
      </DialogHeader>

      <div className={s.trilha} aria-hidden="true">
        {PASSOS.map((nome, i) => (
          <span key={nome} className={s.passo} data-feito={i <= passo ? "" : undefined} />
        ))}
      </div>

      {/* ---- Passo 1: canal e conta ---- */}
      {passo === 0 && (
        <>
          <CampoDeEscolha id="camp-channel" rotulo="Canal">
            <Select
              value={form.canal}
              onValueChange={(v) => mudar({ canal: v as CampaignChannel, contaId: primeiraConta(v as CampaignChannel, contas), modelo: "", variaveis: [] })}
            >
              <SelectTrigger id="camp-channel" className={classesCampo.gatilho}><SelectValue /></SelectTrigger>
              <SelectContent>
                {canais.map((c) => <SelectItem key={c} value={c}>{channelMeta(c).label}</SelectItem>)}
              </SelectContent>
            </Select>
          </CampoDeEscolha>

          {/* Rádio de verdade: as setas andam entre as contas, e a indisponível diz o porquê. */}
          <fieldset className={s.grupo}>
            <legend className={s.legenda}>Enviar por</legend>
            {opcoes.map(({ provider, conta, motivo }) => {
              const id = `camp-conta-${conta?.id ?? provider}`;
              return (
                <label key={id} className={s.opcao} data-desligada={motivo ? "" : undefined}>
                  <input
                    type="radio"
                    name="camp-conta"
                    value={conta?.id ?? provider}
                    className={s.radio}
                    checked={!!conta && form.contaId === conta.id}
                    disabled={!!motivo}
                    aria-labelledby={`${id}-nome`}
                    aria-describedby={`${id}-detalhe`}
                    onChange={() => conta && mudar({ contaId: conta.id, modelo: "", variaveis: [] })}
                  />
                  <Logos ids={[provider]} size={20} />
                  <span className={s.opcaoTextos}>
                    <span id={`${id}-nome`} className={s.opcaoNome}>{conta ? rotuloDaConta(conta) : PROVIDER_LABEL[provider]}</span>
                    <span id={`${id}-detalhe`} className={s.opcaoMotivo}>
                      {motivo ?? porOndeSai(provider, conta)}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        </>
      )}

      {/* ---- Passo 2: público ---- */}
      {passo === 1 && (
        <>
          <CampoDeEscolha id="camp-audience" rotulo="Público">
            <Select value={form.publico} onValueChange={(v) => mudar({ publico: v })}>
              <SelectTrigger id="camp-audience" className={classesCampo.gatilho}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos que o {canal} alcança</SelectItem>
                <SelectItem value={POR_TAG}>Por tag</SelectItem>
              </SelectContent>
            </Select>
          </CampoDeEscolha>

          {porTag && (
            <CampoDeEscolha id="camp-tag" rotulo="Tag">
              <Select value={form.tagId} onValueChange={(v) => mudar({ tagId: v })}>
                <SelectTrigger id="camp-tag" className={classesCampo.gatilho}>
                  <SelectValue placeholder="Escolha a tag" />
                </SelectTrigger>
                <SelectContent>
                  {(tags ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </CampoDeEscolha>
          )}

          <div className={s.bloco} aria-live="polite" data-testid="campanha-alcance">
            <p className="m-0">
              {alcance.error ? textoDoErro(alcance.error, "Não foi possível contar os contatos agora. Dá para seguir.")
                : alcance.isLoading ? "Contando…"
                : alcance.data === undefined ? "Escolha o público para ver quantos recebem."
                : `${plural(alcance.data, "contato recebe", "contatos recebem")} esta campanha.`}
            </p>
            <p className={`m-0 ${s.blocoApoio}`}>
              {noWhatsapp
                ? "Número repetido recebe uma vez só. Contatos inativos ficam de fora."
                : `Conta só quem já tem o ${canal} registrado, em geral quem já conversou com você por lá.`}
            </p>
          </div>
        </>
      )}

      {/* ---- Passo 3: mensagem ---- */}
      {passo === 2 && (
        <>
          <Campo id="camp-name" rotulo="Nome da campanha" value={form.nome} onChange={(e) => mudar({ nome: e.target.value })} autoFocus />

          {noWhatsapp && (
            <EscolhaDoModelo
              id="camp-template"
              leitura={modelos}
              valor={form.modelo}
              aoMudar={(v) => mudar({ modelo: v, variaveis: variaveisIniciais(aprovados.find((t) => chaveDoModelo(t) === v)?.body_text ?? "") })}
              semModelo={modeloObrigatorio ? undefined : "Sem modelo: só para quem escreveu nas últimas 24 horas"}
              dica="O WhatsApp só deixa começar conversa com um modelo aprovado."
              aoSair={fechar}
            />
          )}

          {modelo && (
            <VariaveisDoModelo id="camp-var" corpo={modelo.body_text} variaveis={form.variaveis} aoMudar={(variaveis) => mudar({ variaveis })} />
          )}
          {textoLivre && (
            <CampoComVariaveis
              id="camp-msg"
              label="Mensagem"
              value={form.mensagem}
              onChange={(mensagem) => mudar({ mensagem })}
              variaveis={VARIAVEIS_CAMPANHA}
              valores={{ nome: "Ana", empresa: "Padaria Sol" }}
              placeholder="Olá {{nome}}, temos uma novidade para você…"
              testId="campanha-mensagem"
            />
          )}
        </>
      )}

      {/* ---- Passo 4: agendamento ---- */}
      {passo === 3 && (
        <Campo
          id="camp-schedule"
          rotulo="Agendamento (opcional)"
          type="datetime-local"
          {...limitesDoCampo()}
          value={form.quando}
          onChange={(e) => mudar({ quando: e.target.value })}
          dica={`Com um horário, ela sai sozinha.${foraDeBrasilia() ? " Use o horário de Brasília." : ""} Vazio, fica como rascunho até você disparar.`}
        />
      )}

      {/* ---- Passo 5: revisão ---- */}
      {ultimo && (
        <>
          <dl className={s.revisao} data-testid="campanha-revisao">
            {revisao.map(([rotulo, valor]) => (
              <div key={rotulo} className={s.revisaoLinha}>
                <dt>{rotulo}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
          <div className={s.bloco}>
            <p className={`m-0 ${s.blocoApoio}`}>Mensagem</p>
            <p className={s.previa} data-testid="campanha-revisao-mensagem">
              {modelo ? previaDoModelo(modelo.body_text, form.variaveis) : form.mensagem.trim()}
            </p>
          </div>
          <p className={s.texto}>
            {form.quando ? `A campanha sai sozinha em ${dataEHora(form.quando)}.` : "A campanha fica como rascunho e só sai quando você clicar em Disparar."}
            {modelo && " Quem cobra cada mensagem entregue é a Meta, no cartão da sua conta do WhatsApp, mesmo com o envio pelo Zernio."}
          </p>
        </>
      )}

      {bloqueio && (
        <p id="camp-motivo" className={s.motivo} aria-live="polite" data-testid="campanha-motivo">
          <CircleAlert size={16} strokeWidth={2} aria-hidden="true" />
          {bloqueio}
        </p>
      )}

      <DialogFooter className={s.rodape}>
        <Botao
          variante="contorno"
          icone={passo === 0 ? undefined : <ChevronLeft size={18} strokeWidth={1.5} />}
          onClick={() => (passo === 0 ? fechar() : setPasso((v) => v - 1))}
        >
          {passo === 0 ? "Cancelar" : "Voltar"}
        </Botao>
        {ultimo ? (
          <Botao onClick={salvar} carregando={criar.isPending} disabled={!!bloqueio} data-testid="campanha-criar">
            {form.quando ? "Agendar campanha" : "Criar campanha"}
          </Botao>
        ) : (
          <Botao
            onClick={() => setPasso((v) => v + 1)}
            disabled={!!bloqueio}
            aria-describedby={bloqueio ? "camp-motivo" : undefined}
            iconeDepois={<ChevronRight size={18} strokeWidth={1.5} />}
            data-testid="campanha-avancar"
          >
            Avançar
          </Botao>
        )}
      </DialogFooter>
    </div>
  );
}
