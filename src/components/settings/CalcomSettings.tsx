import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Botao, Campo, Esqueleto } from "@/components/via";
import { Checkbox } from "@/components/ui/checkbox";
import { ApiKeyTutorialDialog } from "@/components/settings/ApiKeyTutorialDialog";
import { DesconectarIntegracao } from "@/components/settings/DesconectarIntegracao";
import { EnderecoParaCopiar } from "@/components/settings/integracoes/EnderecoParaCopiar";
import { ErroDeLeitura } from "@/components/settings/integracoes/ErroDeLeitura";
import { s } from "@/components/settings/integracoes/estilos";
import { useOrgId } from "@/hooks/useOrgId";
import { CALCOM_DEFAULTS, useCalcomConfig, useSaveCalcomConfig, type CalcomConfig } from "@/hooks/useCalcom";
import { textoDoErro } from "@/lib/erroNaTela";
import { enderecoDaFunction } from "@/lib/enderecoDaFunction";

/** A reunião sempre entra na Agenda e no histórico do contato. O que se escolhe é o resto. */
const AO_CONFIRMAR: { campo: "link_deal" | "notify_agent"; rotulo: string }[] = [
  { campo: "link_deal", rotulo: "Vincular ao negócio ativo do contato" },
  { campo: "notify_agent", rotulo: "Avisar o responsável, inclusive quando o cliente remarca ou cancela" },
];

/**
 * Configurações > Integrações > Agendamento (Cal.com), da Parte 11 do Sprint 10A.
 *
 * O link é oferecido pela IA nas conversas; o aviso de agendamento (o webhook,
 * colado no Cal.com) põe cada reunião na Agenda e muda ou cancela a que mudar lá.
 */
export default function CalcomSettings() {
  const orgId = useOrgId();
  const { data, isLoading, isError, isFetching, refetch } = useCalcomConfig();
  const salvar = useSaveCalcomConfig();

  const [form, setForm] = useState<CalcomConfig>(CALCOM_DEFAULTS);

  useEffect(() => {
    if (data) setForm(data.config);
  }, [data]);

  // O ?org= identifica a organização: a URL da function é uma só para todas.
  const webhookUrl = orgId
    ? `${enderecoDaFunction("calcom-webhook")}?org=${orgId}`
    : "";
  // "Remover integração" olha o link salvo, não o que está sendo digitado: um link
  // ainda não salvo não tem o que remover.
  const linkSalvo = !!data?.config.scheduling_link?.trim();

  const testarLink = () => {
    const link = form.scheduling_link.trim();
    if (!link) {
      toast.error("Informe o link de agendamento primeiro.");
      return;
    }
    window.open(link.startsWith("http") ? link : `https://${link}`, "_blank", "noopener");
  };

  // Um formulário que só salva: o aviso de sucesso fica.
  const submeter = async () => {
    try {
      await salvar.mutateAsync(form);
      toast.success("Integração de agendamento salva.");
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível salvar. Tente de novo."));
    }
  };

  // O link some do campo e o estado do cartão muda na hora: só o erro avisa, e relança
  // para a confirmação ficar aberta.
  const removerCalcom = async () => {
    try {
      // Só o link some: as preferências de "o que fazer ao confirmar" ficam
      // como estavam, para reconectar não exigir reconfigurar tudo.
      await salvar.mutateAsync({ ...form, scheduling_link: "" });
      setForm((f) => ({ ...f, scheduling_link: "" }));
    } catch (e) {
      toast.error(textoDoErro(e, "Não foi possível remover. Tente de novo."));
      throw e;
    }
  };

  if (isLoading) {
    return (
      <div role="status" aria-label="Carregando o agendamento">
        <Esqueleto forma="bloco" altura={160} raio="item" />
      </div>
    );
  }

  // Sem ler o que está salvo, o formulário viria com o padrão, e "Salvar" apagaria o link e
  // trocaria a chave secreta. `null` é "nada salvo ainda" (pode configurar); `undefined` com
  // erro é a leitura que falhou.
  if (isError && data === undefined) {
    return (
      <ErroDeLeitura titulo="Não foi possível carregar o agendamento" tentando={isFetching} aoTentarDeNovo={() => void refetch()}>
        Tente de novo para ver e mudar o que está salvo.
      </ErroDeLeitura>
    );
  }

  return (
    <div className={s.corpo}>
      {/* Mesma ajuda das outras integrações: o link sozinho não basta, é o aviso
          de agendamento que faz a reunião virar atividade no CRM. */}
      <div className={s.acoes}>
        <ApiKeyTutorialDialog service="calcom" />
      </div>

      <div className={s.campoComAcao}>
        <Campo
          id="calcom-link"
          rotulo="Link de agendamento"
          placeholder="https://cal.com/seu-usuario/reuniao-30min"
          value={form.scheduling_link}
          onChange={(e) => setForm({ ...form, scheduling_link: e.target.value })}
          data-testid="calcom-link"
        />
        <Botao variante="contorno" icone={<ExternalLink size={18} strokeWidth={1.5} />} onClick={testarLink}>
          Testar link
        </Botao>
      </div>

      <EnderecoParaCopiar
        id="calcom-webhook"
        rotulo="Endereço do aviso de agendamento"
        valor={webhookUrl}
        dica={'No Cal.com, abra Configurações › Desenvolvedor › Webhooks, crie um novo com este endereço e marque os eventos de reserva criada, remarcada e cancelada ("Booking created", "rescheduled" e "canceled").'}
        copiado="Endereço copiado. Cole no Cal.com."
      />

      {data?.config.webhook_secret ? (
        <EnderecoParaCopiar
          id="calcom-secret"
          rotulo="Chave secreta do aviso"
          valor={data.config.webhook_secret}
          dica="Cole no campo da chave secreta, no mesmo aviso do Cal.com. Sem ela, o CRM recusa os agendamentos: é assim que ele confere que o aviso veio mesmo do Cal.com."
          copiado="Chave secreta copiada. Cole no Cal.com."
          testId="calcom-secret"
        />
      ) : (
        <p className={s.nota}>
          A chave secreta do aviso nasce quando você salva o agendamento. Sem ela no Cal.com, o CRM
          recusa os agendamentos.
        </p>
      )}

      <fieldset className={s.grupo}>
        <legend>Quando o cliente marcar uma reunião</legend>
        {AO_CONFIRMAR.map(({ campo, rotulo }) => (
          <label key={campo} className={s.marcar} htmlFor={`calcom-${campo}`}>
            <Checkbox
              id={`calcom-${campo}`}
              checked={form[campo]}
              onCheckedChange={(v) => setForm({ ...form, [campo]: v === true })}
            />
            {rotulo}
          </label>
        ))}
      </fieldset>

      <div className={s.fim}>
        {linkSalvo && (
          <DesconectarIntegracao
            titulo="Remover o agendamento pelo Cal.com?"
            consequencia="A IA deixa de oferecer o link de reunião nas conversas e as reuniões novas não entram na Agenda. As que já estão lá continuam, e o aviso segue cadastrado no Cal.com. Para voltar, basta salvar o link de novo."
            rotulo="Remover integração"
            onConfirmar={removerCalcom}
            disabled={salvar.isPending}
            // A mesma altura do "Salvar agendamento", ao lado.
            tamanho="padrao"
            testId="desconectar-calcom"
          />
        )}
        <Botao onClick={submeter} carregando={salvar.isPending} data-testid="calcom-salvar">
          Salvar agendamento
        </Botao>
      </div>
    </div>
  );
}
