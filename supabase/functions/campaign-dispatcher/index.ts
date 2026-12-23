// Dispara as campanhas pela API oficial da Meta e pelo Zernio. A Evolution fica de fora:
// é conexão não oficial, e o WhatsApp bloqueia quem manda em massa por ela.
//
// Quem chama: o administrador, no botão da tela, que recebe a resposta na hora enquanto o
// envio segue; e o agendamento do banco, a cada minuto, para a campanha marcada e para
// a que não coube na rodada anterior. Uma lista grande sai em várias rodadas.
//
// O banco reserva cada pessoa antes do envio (reservar_destinatarios), então duas rodadas
// juntas não mandam em dobro. Quando a falha é do número, e não das pessoas, a campanha
// pausa com o motivo e a lista continua na fila (rodada.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { contaConectadaNoZernio, contasDaOrg, nomeDoCanal, type Provedor } from "../_shared/canal.ts";
import { servir } from "../_shared/distribuicao.ts";
import { mandarPelaMeta, mandarPeloZernio, type ResultadoEnvio } from "../_shared/envio.ts";
import { registrarEnvio } from "../_shared/envioDoCrm.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";
import { cronAutorizado } from "../_shared/seguranca.ts";
import { semTelefone, telefoneParaEnvio } from "../_shared/telefone.ts";
import { enviarTemplate, modeloPara, prepararModelo } from "../_shared/templateWhatsapp.ts";
import { type Pessoa, preencher, valoresDaPessoa } from "../_shared/textoComVariaveis.ts";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { lerVariaveis, variaveisDoTexto } from "../_shared/variaveisDoModelo.ts";
import { type FimDaRodada, rodar } from "./rodada.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** O tempo máximo de uma function é 150 s. */
const TEMPO_MS = 100_000;
const POR_LOTE = 40;

interface Campanha {
  id: string;
  org_id: string;
  name: string;
  status: string;
  channel: string;
  provider: string;
  channel_account_id: string | null;
  message_template: string;
  variables: unknown;
  template_name: string | null;
  template_language: string | null;
  sent_count: number;
}

type Destinatario = Pessoa & { id: string; destino: string };
type Mandar = (para: string, destinatario: Destinatario) => Promise<ResultadoEnvio & { texto?: string }>;

interface Pronta {
  contaId: string;
  mandar: Mandar;
}

/** O telefone do cadastro pode estar sem o 55 ou com máscara. null: está incompleto. */
const destinoDe = (c: Campanha, { destino }: Destinatario): string | null =>
  c.channel === "whatsapp" && !semTelefone(destino) ? telefoneParaEnvio(destino) : destino;

/** Confere o número e o modelo antes de começar: se algo não serve, ninguém da lista é gasto. */
async function preparar(admin: SupabaseClient, c: Campanha): Promise<Pronta | { erro: string }> {
  const { provider, channel } = c;
  if (provider !== "meta_official" && provider !== "zernio") {
    return { erro: "Campanha só sai pela API oficial da Meta ou pelo Zernio." };
  }
  if (provider === "meta_official" && channel !== "whatsapp") {
    return { erro: `Pela Meta, a campanha sai só no WhatsApp. No ${nomeDoCanal(channel)}, só dá para responder quem escreveu primeiro.` };
  }
  // Número que só responde nunca começa conversa. O que a pessoa escolheu ao criar é ele ou
  // nenhum: sair por outro mostraria ao cliente um número que ele não conhece.
  const contas = await contasDaOrg(admin, c.org_id, { provider: provider as Provedor, channel, papel: "ativo" });
  const conta = c.channel_account_id ? contas.find((x) => x.id === c.channel_account_id) : contas[0];
  if (!conta) {
    return {
      erro: c.channel_account_id
        ? "O número desta campanha foi desligado ou passou a só responder. Veja em Configurações > Canais."
        : `Nenhuma conta do ${nomeDoCanal(channel)} pode começar conversas. Veja em Configurações > Canais.`,
    };
  }

  if (channel === "whatsapp" && c.template_name) {
    const lido = await prepararModelo(admin, conta, { nome: c.template_name, idioma: c.template_language || "pt_BR" });
    if ("erro" in lido) return lido;
    const gravadas = lerVariaveis(c.variables);
    const variaveis = gravadas?.length === 0 ? variaveisDoTexto(c.message_template) : gravadas;
    // Um teste com valores quaisquer: modelo reprovado ou com outra quantidade de variáveis para aqui.
    const teste = variaveis && lido(variaveis.map(() => "teste"));
    if (!teste) return { erro: "As variáveis do modelo precisam ser escolhidas de novo." };
    if ("erro" in teste) return teste;
    return {
      contaId: conta.id,
      mandar: async (para, pessoa) => {
        const modelo = modeloPara(lido, variaveis, valoresDaPessoa(pessoa));
        if ("erro" in modelo) return { ok: false, providerMessageId: null, motivo: modelo.erro, daPessoa: true };
        return { ...await enviarTemplate(modelo.canal, para, modelo.template, modelo.params), texto: modelo.texto };
      },
    };
  }

  if (conta.meta) {
    const { meta } = conta;
    return {
      contaId: conta.id,
      mandar: async (para, pessoa) => {
        const texto = preencher(c.message_template, valoresDaPessoa(pessoa));
        return { ...await mandarPelaMeta(meta, para, { type: "text", text: { body: texto } }), texto };
      },
    };
  }

  if (channel === "whatsapp") return { erro: "Pelo Zernio, a campanha de WhatsApp precisa de um modelo aprovado." };
  const zernio = conta.zernio!;
  const accountId = zernio.account_id ?? await contaConectadaNoZernio(zernio, channel);
  if (!accountId) return { erro: `Nenhuma conta do ${nomeDoCanal(channel)} está conectada no Zernio. Veja em Configurações > Canais.` };
  return {
    contaId: conta.id,
    mandar: async (para, pessoa) => {
      const texto = preencher(c.message_template, valoresDaPessoa(pessoa));
      return { ...await mandarPeloZernio(zernio.api_key, channel, "", { accountId, participantId: para, message: texto }), texto };
    },
  };
}

/** Uma rodada da campanha já reservada. No fim, o banco conta o que saiu e diz se acabou. */
async function disparar(admin: SupabaseClient, c: Campanha, pronta: Pronta | { erro: string }, tempoMs: number): Promise<FimDaRodada> {
  const gravar = async (id: string, dados: Record<string, unknown>) => {
    const { error } = await admin.from("campaign_recipients").update(dados).eq("id", id);
    if (error) console.error(`[campanha] destinatário ${id} não gravado: ${error.message}`);
  };

  const fim: FimDaRodada = "erro" in pronta ? { enviadas: 0, falharam: 0, esperar: false, pausa: pronta.erro } : await rodar<Destinatario>({
    reservar: async () => {
      const { data, error } = await admin.rpc("reservar_destinatarios", { p_campanha: c.id, p_limite: POR_LOTE });
      if (error) throw new Error(`destinatários não reservados: ${error.message}`);
      return data as Destinatario[];
    },
    enviar: async (destinatario) => {
      const para = destinoDe(c, destinatario);
      const envio = para
        ? await pronta.mandar(para, destinatario)
        : { ok: false, providerMessageId: null, motivo: "O telefone deste contato está incompleto.", daPessoa: true };
      if (envio.ok) {
        // Fora de conversa: sem o registro, o aviso do provedor faria este envio passar por
        // algo que a equipe escreveu no celular.
        await registrarEnvio(admin, c.org_id, envio.providerMessageId);
        await gravar(destinatario.id, {
          status: "sent", sent_at: new Date().toISOString(), error_msg: null, sent_content: envio.texto,
          provider_message_id: envio.providerMessageId, channel_account_id: pronta.contaId || null,
        });
      } else {
        await gravar(destinatario.id, { status: "failed", sent_at: null, error_msg: envio.motivo ?? "O canal não aceitou o envio." });
      }
      return envio;
    },
    devolver: async (destinatarios) => {
      if (destinatarios.length === 0) return;
      const { error } = await admin.from("campaign_recipients").update({ status: "pending", sent_at: null, error_msg: null })
        .in("id", destinatarios.map((d) => d.id));
      if (error) console.error(`[campanha] fila não devolvida: ${error.message}`);
    },
    continua: async (enviados, enviadas) => {
      if (enviados.length > 0) {
        const { error } = await admin.rpc("disparos_nas_conversas", { p_destinatarios: enviados.map((d) => d.id) });
        if (error) console.error(`[campanha] disparos fora das conversas: ${error.message}`);
      }
      const { data } = await admin.from("campaigns")
        .update({ rodada_em: new Date().toISOString(), sent_count: c.sent_count + enviadas })
        .eq("id", c.id).eq("status", "sending").select("id").maybeSingle();
      return !!data;
    },
  }, { tempoMs });

  const { error } = await admin.rpc("fechar_rodada", { p_campanha: c.id, p_motivo: fim.pausa });
  if (error) console.error(`[campanha] rodada não fechada: ${error.message}`);
  if (fim.pausa) {
    const { error: semAviso } = await admin.rpc("notify_org_admins", {
      p_org: c.org_id, p_event_type: "campanha_pausada", p_title: "Campanha pausada",
      p_body: `A campanha "${c.name}" parou de enviar. ${fim.pausa}`, p_entity_type: "campaign", p_entity_id: c.id,
    });
    if (semAviso) console.error(`[campanha] pausa sem aviso: ${semAviso.message}`);
  }
  return fim;
}

async function reservar(admin: SupabaseClient, campanha: string | null): Promise<Campanha | null> {
  const { data, error } = await admin.rpc("reservar_campanha", { p_campanha: campanha });
  if (error) throw new Error(`campanha não reservada: ${error.message}`);
  return (data as Campanha[])[0] ?? null;
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (await cronAutorizado(req, admin)) {
      const limite = Date.now() + TEMPO_MS;
      const placar = { campanhas: 0, enviadas: 0, falharam: 0 };
      while (Date.now() < limite) {
        const campanha = await reservar(admin, null);
        if (!campanha) break;
        const fim = await disparar(admin, campanha, await preparar(admin, campanha), limite - Date.now());
        placar.campanhas++;
        placar.enviadas += fim.enviadas;
        placar.falharam += fim.falharam;
        if (fim.esperar) break;
      }
      return json({ ok: true, ...placar });
    }

    // Disparo em massa é ação de administrador, como na tela.
    const sessao = await usuarioAtivo(req, admin, { exigirAdmin: true });
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
    const { campaign_id } = await req.json().catch(() => ({}));
    if (typeof campaign_id !== "string") return json({ error: "Informe campaign_id." }, 400);

    // A empresa entra na busca: o status de uma campanha alheia diria que ela existe.
    const { data } = await admin.from("campaigns").select("*").eq("id", campaign_id).eq("org_id", sessao.usuario.orgId).maybeSingle();
    const campanha = data as Campanha | null;
    if (!campanha) return json({ error: "Campanha não encontrada." }, 404);
    if (campanha.status === "completed") return json({ error: "Esta campanha já terminou." }, 409);
    if (campanha.status === "cancelled") return json({ error: "Esta campanha foi cancelada." }, 409);

    const pronta = await preparar(admin, campanha);
    if ("erro" in pronta) return json({ error: pronta.erro }, 400);
    const reservada = await reservar(admin, campanha.id);
    if (!reservada) {
      // Pausada há instantes: o último lote ainda está saindo.
      return json({ error: campanha.status === "paused" ? "A pausa ainda está terminando. Tente de novo em alguns segundos." : "Esta campanha já está sendo enviada." }, 409);
    }
    await depoisDaResposta(disparar(admin, reservada, pronta, TEMPO_MS));
    return json({ ok: true });
  } catch (err) {
    console.error("[campanha]", err instanceof Error ? err.message : err);
    return json({ error: "Não foi possível disparar a campanha agora. Tente de novo." }, 500);
  }
});
