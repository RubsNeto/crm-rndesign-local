// Quem ficou esperando a IA: escreveu fora do horário dela, ou a resposta falhou no
// caminho. Roda a cada 5 minutos. Quem ela ainda pode responder é respondido, dentro do
// horário; o resto vai para a equipe, com aviso. A regra está no banco (quem_espera_a_ia).
// Se a IA segue falhando (sem crédito, chave recusada, provedor fora do ar), a equipe também
// assume: antes o cliente esperava até três dias e ninguém sabia.
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { dentroDoHorario } from "../_shared/horario.ts";
import { chamarAIA, passarParaAEquipe } from "../_shared/respostaDaIA.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";

interface Esperando {
  conversa: string;
  org: string;
  contato: string | null;
  negocio: string | null;
  /** Por que a IA não pode mais responder. Vazio: ainda pode. */
  motivo: string | null;
  /** Desde quando ele espera. */
  desde: string;
}

/** Cada resposta espera o modelo: poucas por vez, para não esbarrar no limite dele. */
const AO_MESMO_TEMPO = 4;
/** Por quanto tempo uma falha pode ser passageira. */
const INSISTE_MS = 30 * 60_000;
const SEM_CREDITO = 402;

/**
 * As empresas em que a IA está no horário de atendimento agora. `true` quando já estava há meia
 * hora: quem escreveu de madrugada começa a contar da abertura, e não vai para a equipe na primeira falha.
 */
async function noHorario(admin: SupabaseClient, orgs: string[]): Promise<Map<string, boolean>> {
  if (orgs.length === 0) return new Map();
  const { data, error } = await admin.from("ai_messaging_config").select("org_id, working_hours, org:organizations(timezone)").in("org_id", orgs);
  if (error) throw new Error(`horário da IA não lido: ${error.message}`);
  const linhas = (data ?? []) as unknown as { org_id: string; working_hours: unknown; org: { timezone: string | null } | null }[];
  const aberta = (l: (typeof linhas)[number], instante?: Date) => dentroDoHorario(l.working_hours, l.org?.timezone || "America/Sao_Paulo", instante);
  return new Map(linhas.filter((l) => aberta(l)).map((l) => [l.org_id, aberta(l, new Date(Date.now() - INSISTE_MS))]));
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const { data, error } = await admin.rpc("quem_espera_a_ia");
    if (error) throw new Error(`fila não lida: ${error.message}`);
    const fila = (data ?? []) as Esperando[];

    const abertas = await noHorario(admin, [...new Set(fila.filter((e) => !e.motivo).map((e) => e.org))]);
    const agora = fila.filter((e) => e.motivo || abertas.has(e.org));
    const { feitos } = await porGrupo(agora, (e) => e.conversa, async (e) => {
      let motivo = e.motivo;
      if (!motivo) {
        const falha = await chamarAIA(e.conversa);
        // Sem crédito a IA não volta sozinha. O resto pode ser passageiro: meia hora de tentativas.
        const insistiu = !!abertas.get(e.org) && Date.now() - Date.parse(e.desde) > INSISTE_MS;
        if (falha && (falha.status === SEM_CREDITO || insistiu)) motivo = falha.motivo;
      }
      if (motivo) await passarParaAEquipe(admin, { id: e.conversa, orgId: e.org, contactId: e.contato, dealId: e.negocio }, motivo);
    }, { aoMesmoTempo: AO_MESMO_TEMPO });
    return Response.json({ ok: true, esperando: fila.length, tratadas: feitos });
  } catch (err) {
    console.error("[ia-retomada]", err instanceof Error ? err.message : err);
    return Response.json({ error: "Não foi possível retomar as conversas agora." }, { status: 500 });
  }
});
