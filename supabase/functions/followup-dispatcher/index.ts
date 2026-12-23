// Follow-up: quando o cliente para de responder no WhatsApp, as mensagens das etapas saem
// sozinhas, no prazo de cada uma. Roda pelo agendamento do banco.
//
// Quem está em silêncio, qual é a etapa da vez e o que fazer no fim delas é regra do banco
// (reservar_followups), que conta a tentativa antes do envio. Aqui a mensagem é montada e
// enviada. Pela Meta e pelo Zernio, depois de 24 horas só chega modelo aprovado.
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { contaDaConversa } from "../_shared/canal.ts";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import {
  COLUNAS_DO_ENVIO, enviarModeloNaConversa, enviarNaConversa, type ConversaParaEnvio, type MensagemDoCrm,
} from "../_shared/entrega.ts";
import { dentroDoHorario } from "../_shared/horario.ts";
import { CANAL_DESLIGADO } from "../_shared/motivoDaFalha.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { modeloPara, prepararModelo } from "../_shared/templateWhatsapp.ts";
import { type Pessoa, preencher, type Valores, valoresDaPessoa } from "../_shared/textoComVariaveis.ts";
import { lerVariaveis } from "../_shared/variaveisDoModelo.ts";

/** Por rodada. O WhatsApp bloqueia o número não oficial que manda muita mensagem de uma vez. */
const POR_EMPRESA = 40;
const TEMPO_MS = 100_000;
/** Validade do link do anexo: o provedor baixa na hora do envio. */
const VALIDADE_DO_LINK_S = 3600;

interface Empresa {
  org_id: string;
  /** Nome da atendente de IA, para assinar quando ninguém da equipe atende a conversa. */
  agente: string;
}

interface Etapa {
  id: string;
  message_template: string;
  media_type: "image" | "video" | "document" | null;
  media_path: string | null;
  media_url: string | null;
  media_filename: string | null;
  template_name: string | null;
  template_language: string | null;
  template_variables: unknown;
}

type Conversa = ConversaParaEnvio & {
  assigned_to: string | null;
  contact: (Pessoa & { company: { name: string } | null }) | null;
};

async function empresasNoHorario(admin: SupabaseClient): Promise<Empresa[]> {
  const { data, error } = await admin.from("followup_configs")
    .select("org_id, org:organizations(timezone, ai_messaging_config(working_hours, agent_name))").eq("is_active", true);
  if (error) throw new Error(`empresas não lidas: ${error.message}`);
  const linhas = (data ?? []) as unknown as {
    org_id: string; org: { timezone: string | null; ai_messaging_config: { working_hours: unknown; agent_name: string | null } | null } | null;
  }[];
  return linhas
    .filter(({ org }) => dentroDoHorario(org?.ai_messaging_config?.working_hours, org?.timezone || "America/Sao_Paulo"))
    .map(({ org_id, org }) => ({ org_id, agente: org?.ai_messaging_config?.agent_name ?? "" }));
}

/** Quem assina a mensagem: o primeiro nome de quem atende a conversa ou, sem ninguém, a atendente de IA. */
async function quemAssina(admin: SupabaseClient, atendente: string | null, agente: string): Promise<string> {
  if (!atendente) return agente;
  const { data } = await admin.from("profiles").select("full_name").eq("id", atendente).maybeSingle();
  return (data?.full_name as string | null)?.trim().split(/\s+/)[0] || agente;
}

async function anexoDa(admin: SupabaseClient, etapa: Etapa, orgId: string): Promise<MensagemDoCrm["arquivo"]> {
  const guardado = etapa.media_url || etapa.media_path;
  if (!etapa.media_type || !guardado) return null;
  // O arquivo tem que estar na pasta da empresa: quem assina o link aqui é o servidor, que alcança todas.
  const link = etapa.media_url
    || (guardado.startsWith(`${orgId}/`)
      ? (await admin.storage.from("whatsapp-media").createSignedUrl(guardado, VALIDADE_DO_LINK_S)).data?.signedUrl
      : null);
  if (!link) throw new Error("O arquivo desta etapa não foi encontrado. Anexe de novo.");
  return { tipo: etapa.media_type, link, nome: etapa.media_filename, guardado };
}

/** Manda a etapa. Devolve por que não saiu, ou null. */
async function enviarEtapa(
  admin: SupabaseClient, conversa: Conversa, etapa: Etapa, textoLivre: boolean, pessoa: Valores,
  lerModelo: (conversa: Conversa, etapa: Etapa) => ReturnType<typeof prepararModelo>,
): Promise<string | null> {
  if (textoLivre && (etapa.message_template.trim() || etapa.media_type)) {
    const envio = await enviarNaConversa(admin, conversa, {
      texto: preencher(etapa.message_template, pessoa), arquivo: await anexoDa(admin, etapa, conversa.org_id),
    });
    return envio.ok ? null : envio.motivo ?? "O canal não aceitou o envio.";
  }
  if (conversa.provider === "evolution") return "Esta etapa só tem um modelo aprovado, que este número não usa. Escreva a mensagem dela.";
  if (!etapa.template_name) return "Passaram mais de 24 horas desde a última mensagem do cliente: esta etapa precisa de um modelo aprovado.";
  const lido = await lerModelo(conversa, etapa);
  const modelo = "erro" in lido ? lido : modeloPara(lido, lerVariaveis(etapa.template_variables), pessoa);
  if ("erro" in modelo) return modelo.erro;
  const envio = await enviarModeloNaConversa(admin, conversa, modelo);
  return envio.ok ? null : envio.motivo ?? "O canal não aceitou o envio.";
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const fim = Date.now() + TEMPO_MS;
    const placar = { enviadas: 0, falharam: 0 };

    // Cada modelo é lido no provedor uma vez por rodada, não a cada mensagem.
    const modelos = new Map<string, ReturnType<typeof prepararModelo>>();
    const lerModelo = (conversa: Conversa, etapa: Etapa) => {
      const chave = [conversa.org_id, conversa.provider, conversa.channel_account_id, etapa.id].join("|");
      const pedido = modelos.get(chave) ?? contaDaConversa(admin, conversa).then((conta) =>
        conta ? prepararModelo(admin, conta, { nome: etapa.template_name!, idioma: etapa.template_language || "pt_BR" }) : { erro: CANAL_DESLIGADO });
      modelos.set(chave, pedido);
      return pedido;
    };

    await porGrupo(await empresasNoHorario(admin), (e) => e.org_id, async (empresa) => {
      const { data: lidas, error } = await admin.from("followup_steps")
        .select("id, message_template, media_type, media_path, media_url, media_filename, template_name, template_language, template_variables")
        .eq("org_id", empresa.org_id);
      if (error) throw new Error(`etapas não lidas: ${error.message}`);
      const etapas = new Map((lidas as Etapa[]).map((e) => [e.id, e]));

      // Uma reserva por envio: se o tempo acabar, ninguém fica contado sem ter recebido.
      for (let i = 0; i < POR_EMPRESA && Date.now() < fim; i++) {
        const { data: reserva, error: naoReservou } = await admin.rpc("reservar_followups", { p_org: empresa.org_id, p_limite: 1 });
        if (naoReservou) throw new Error(`follow-up não reservado: ${naoReservou.message}`);
        const [vez] = reserva as { execucao: string; conversa: string; etapa: string; texto_livre: boolean }[];
        if (!vez) return;

        const { data } = await admin.from("conversations")
          .select(`${COLUNAS_DO_ENVIO}, assigned_to, contact:contacts(first_name, last_name, email, telefone:whatsapp_phone, company:companies(name))`)
          .eq("id", vez.conversa).single();
        const conversa = data as unknown as Conversa;
        const pessoa = valoresDaPessoa(
          { ...conversa.contact, empresa: conversa.contact?.company?.name },
          { agente: await quemAssina(admin, conversa.assigned_to, empresa.agente) },
        );
        const motivo = await enviarEtapa(admin, conversa, etapas.get(vez.etapa)!, vez.texto_livre, pessoa, lerModelo)
          .catch((e) => (e instanceof Error ? e.message : String(e)));
        placar[motivo ? "falharam" : "enviadas"]++;
        if (motivo) await admin.from("followup_executions").update({ motivo }).eq("id", vez.execucao).eq("status", "pending");
      }
    }, { tempoMs: TEMPO_MS });
    return Response.json({ ok: true, ...placar });
  } catch (err) {
    console.error("[follow-up]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Não foi possível enviar o follow-up agora." }, { status: 500 });
  }
});
