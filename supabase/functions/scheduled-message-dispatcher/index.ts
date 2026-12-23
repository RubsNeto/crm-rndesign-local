// Mensagens agendadas, pela equipe ou pela IA fora do horário. Roda pelo agendamento do
// banco.
//
// Cada uma é reservada antes de sair, e números diferentes andam ao mesmo tempo: um
// provedor fora do ar não segura as mensagens dos outros. A que não sai fica com o motivo
// e avisa quem agendou (gatilho avisar_agendada_que_falhou).
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { COLUNAS_DO_ENVIO, enviarNaConversa, type ConversaParaEnvio } from "../_shared/entrega.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { type Pessoa, preencher, valoresDaPessoa } from "../_shared/textoComVariaveis.ts";

/** Os ids vão no endereço do pedido: muito mais que isto passa do tamanho aceito. */
const POR_RODADA = 100;
/** Mais que o tempo de uma function: depois disso ninguém está enviando. */
const INTERROMPIDA_MS = 10 * 60_000;

interface Agendada {
  id: string;
  org_id: string;
  contact_id: string;
  conversation_id: string | null;
  message: string;
  /** Quem agendou. Vazio: uma automação, uma etapa do funil ou a abordagem da IA. */
  created_by: string | null;
}
type Conversa = ConversaParaEnvio & { status: string; contact_id: string | null };
type Contato = Pessoa & { id: string };

const unicos = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => !!id))];

/**
 * Por onde cada mensagem sai: a conversa gravada nela ou, sem nenhuma, a mais recente do
 * contato que não está encerrada. Com vários números, trocar de conversa trocaria de
 * número: a gravada que não serve mais é falha, nunca cai em outra.
 */
async function conversasDe(admin: SupabaseClient, mensagens: Agendada[]): Promise<(m: Agendada) => Conversa | undefined> {
  const colunas = `${COLUNAS_DO_ENVIO}, status, contact_id`;
  const semConversa = unicos(mensagens.map((m) => (m.conversation_id ? null : m.contact_id)));
  const [gravadas, doContato] = await Promise.all([
    admin.from("conversations").select(colunas).in("id", unicos(mensagens.map((m) => m.conversation_id))),
    admin.from("conversations").select(colunas).in("contact_id", semConversa).neq("status", "closed").eq("is_demo", false)
      .order("last_message_at", { ascending: false, nullsFirst: false }),
  ]);
  if (gravadas.error || doContato.error) throw new Error(`conversas não lidas: ${(gravadas.error ?? doContato.error)!.message}`);
  const porId = new Map((gravadas.data as unknown as Conversa[]).map((c) => [c.id, c]));
  const recentes = doContato.data as unknown as Conversa[];
  return (m) => (m.conversation_id ? porId.get(m.conversation_id) : recentes.find((c) => c.contact_id === m.contact_id));
}

/** Por que a mensagem não tem como sair, ou null. */
function impedimento(m: Agendada, conversa: Conversa | undefined): string | null {
  if (!conversa) {
    return m.conversation_id ? "A conversa desta mensagem não existe mais." : "O contato não tem uma conversa aberta para receber a mensagem.";
  }
  if (conversa.org_id !== m.org_id) return "A conversa desta mensagem não existe mais.";
  if (conversa.is_demo) return "Conversa de exemplo não recebe mensagem de verdade.";
  if (conversa.status === "closed") return "A conversa foi encerrada antes do envio. Reabra a conversa e agende de novo.";
  return null;
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const agora = () => new Date().toISOString();
    await admin.from("scheduled_messages")
      .update({ status: "failed", sent_at: null, error_msg: "O envio foi interrompido. Veja se a mensagem chegou antes de enviar de novo." })
      .eq("status", "sending").lt("sent_at", new Date(Date.now() - INTERROMPIDA_MS).toISOString());

    const { data, error } = await admin.from("scheduled_messages")
      .select("id, org_id, contact_id, conversation_id, message, created_by")
      .eq("status", "pending").lte("scheduled_at", agora())
      .order("scheduled_at", { ascending: true }).limit(POR_RODADA);
    if (error) throw new Error(`agendadas não lidas: ${error.message}`);
    const mensagens = (data ?? []) as Agendada[];
    if (mensagens.length === 0) return Response.json({ ok: true, enviadas: 0, falharam: 0 });

    const conversaDe = await conversasDe(admin, mensagens);
    const { data: contatos } = await admin.from("contacts").select("id, first_name, last_name, email, telefone:phone, company:companies(name)")
      .in("id", unicos(mensagens.map((m) => m.contact_id)));
    const contatoDe = new Map(((contatos ?? []) as unknown as (Contato & { company: { name: string } | null })[])
      .map((c) => [c.id, { ...c, empresa: c.company?.name }]));

    const placar = { enviadas: 0, falharam: 0 };
    const enviar = async (m: Agendada) => {
      const { data: reservada } = await admin.from("scheduled_messages").update({ status: "sending", sent_at: agora() })
        .eq("id", m.id).eq("status", "pending").select("id").maybeSingle();
      // Outra rodada já pegou, ou alguém cancelou agora há pouco.
      if (!reservada) return;

      const conversa = conversaDe(m);
      const texto = preencher(m.message, valoresDaPessoa(contatoDe.get(m.contact_id)));
      let motivo = impedimento(m, conversa) ?? (texto.trim() ? null : "A mensagem ficou sem texto: faltam no contato os dados que ela usa.");
      if (!motivo) {
        const envio = await enviarNaConversa(admin, conversa!, {
          texto, scheduled_message_id: m.id,
          // "Recebemos sua mensagem" não responde ninguém: o cliente continua esperando.
          ...(m.created_by ? {} : { origem: "automacao" as const }),
        });
        motivo = envio.ok ? null : envio.motivo ?? "O canal não aceitou o envio.";
      }
      await admin.from("scheduled_messages")
        .update(motivo ? { status: "failed", sent_at: null, error_msg: motivo } : { status: "sent", sent_at: agora(), error_msg: null })
        .eq("id", m.id);
      placar[motivo ? "falharam" : "enviadas"]++;
    };
    const { sobraram } = await porGrupo(mensagens, (m) => conversaDe(m)?.channel_account_id ?? m.org_id, enviar);
    return Response.json({ ok: true, ...placar, sobraram });
  } catch (err) {
    console.error("[agendadas]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Não foi possível enviar as mensagens agendadas agora." }, { status: 500 });
  }
});
