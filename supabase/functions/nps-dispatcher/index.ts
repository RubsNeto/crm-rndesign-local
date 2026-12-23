// Pesquisa de satisfação: a pergunta depois que a conversa é encerrada e o agradecimento
// depois da nota. Roda pelo agendamento do banco, que também escolhe quem recebe
// (conversas_para_a_pesquisa) e lê a nota na resposta (capture_nps_response).
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { COLUNAS_DO_ENVIO, enviarNaConversa, type ConversaParaEnvio } from "../_shared/entrega.ts";
import { dentroDoHorario } from "../_shared/horario.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { preencher } from "../_shared/textoComVariaveis.ts";

const POR_RODADA = 100;
/** Para cada uma das duas partes: juntas, cabem no tempo de uma function. */
const TEMPO_MS = 50_000;
/** Fora do horário de atendimento, só responde a pesquisa quem acabou de conversar. */
const ACABOU_AGORA_MS = 60 * 60_000;
const UM_DIA_MS = 24 * 60 * 60_000;

interface Empresa {
  pergunta: string;
  agradecimento: string;
  noHorario: boolean;
}

async function empresasComPesquisa(admin: SupabaseClient): Promise<Map<string, Empresa>> {
  const { data, error } = await admin.from("nps_configs")
    .select("org_id, message, thank_you_message, org:organizations(name, timezone, ai_messaging_config(working_hours))")
    .eq("is_active", true);
  if (error) throw new Error(`pesquisas não lidas: ${error.message}`);
  const linhas = (data ?? []) as unknown as {
    org_id: string; message: string; thank_you_message: string | null;
    org: { name: string | null; timezone: string | null; ai_messaging_config: { working_hours: unknown } | null } | null;
  }[];
  return new Map(linhas.map((l) => {
    const nome = { company: l.org?.name?.trim() || "nossa empresa" };
    return [l.org_id, {
      pergunta: preencher(l.message, nome),
      agradecimento: preencher(l.thank_you_message ?? "", nome).trim(),
      noHorario: dentroDoHorario(l.org?.ai_messaging_config?.working_hours, l.org?.timezone || "America/Sao_Paulo"),
    }];
  }));
}

async function perguntar(admin: SupabaseClient, empresas: Map<string, Empresa>): Promise<number> {
  const { data, error } = await admin.rpc("conversas_para_a_pesquisa", { p_limite: POR_RODADA });
  if (error) throw new Error(`fila da pesquisa não lida: ${error.message}`);
  const vez = (data as { conversa: string; empresa: string; encerrada_em: string; alcancavel: boolean }[])
    .filter((f) => empresas.get(f.empresa)?.noHorario || Date.now() - Date.parse(f.encerrada_em) < ACABOU_AGORA_MS);

  let enviadas = 0;
  await porGrupo(vez, (f) => f.empresa, async (f) => {
    // Uma pesquisa por conversa, para sempre. A que não tem como receber fica marcada também.
    const { data: reservada } = await admin.from("conversations").update({ nps_em: new Date().toISOString() })
      .eq("id", f.conversa).is("nps_em", null).select(`${COLUNAS_DO_ENVIO}, contact_id, assigned_to`).maybeSingle();
    if (!reservada || !f.alcancavel) return;
    const conversa = reservada as unknown as ConversaParaEnvio & { contact_id: string | null; assigned_to: string | null };
    const envio = await enviarNaConversa(admin, conversa, { texto: empresas.get(f.empresa)!.pergunta });
    if (!envio.ok) return;
    enviadas++;
    const { error: semLinha } = await admin.from("nps_responses").insert({
      org_id: conversa.org_id, conversation_id: conversa.id, contact_id: conversa.contact_id,
      agent_id: conversa.assigned_to, channel: conversa.channel ?? "whatsapp",
    });
    if (semLinha) console.error(`[pesquisa] a nota da conversa ${conversa.id} não será lida: ${semLinha.message}`);
  }, { tempoMs: TEMPO_MS });
  return enviadas;
}

async function agradecer(admin: SupabaseClient, empresas: Map<string, Empresa>): Promise<number> {
  // Quem deu a nota há mais de um dia já não espera resposta.
  const { data, error } = await admin.from("nps_responses").select("id, org_id").not("score", "is", null).is("thanked_at", null)
    .gt("responded_at", new Date(Date.now() - UM_DIA_MS).toISOString()).in("org_id", [...empresas.keys()]).limit(POR_RODADA);
  if (error) throw new Error(`notas não lidas: ${error.message}`);

  let enviados = 0;
  await porGrupo((data ?? []) as { id: string; org_id: string }[], (r) => r.org_id, async (r) => {
    const { data: reservada } = await admin.from("nps_responses").update({ thanked_at: new Date().toISOString() })
      .eq("id", r.id).is("thanked_at", null).select(`conversation:conversations(${COLUNAS_DO_ENVIO})`).maybeSingle();
    const conversa = (reservada as unknown as { conversation: ConversaParaEnvio | null } | null)?.conversation;
    const texto = empresas.get(r.org_id)!.agradecimento;
    if (!conversa || conversa.is_demo || !texto) return;
    if ((await enviarNaConversa(admin, conversa, { texto })).ok) enviados++;
  }, { tempoMs: TEMPO_MS });
  return enviados;
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const empresas = await empresasComPesquisa(admin);
    if (empresas.size === 0) return Response.json({ ok: true, enviadas: 0, agradecidas: 0 });
    // Quem acabou de responder vem antes: está com o celular na mão.
    const agradecidas = await agradecer(admin, empresas);
    const enviadas = await perguntar(admin, empresas);
    return Response.json({ ok: true, enviadas, agradecidas });
  } catch (err) {
    console.error("[pesquisa]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Não foi possível enviar as pesquisas agora." }, { status: 500 });
  }
});
