// Sequências de e-mail: cada contato inscrito recebe o próximo e-mail no dia certo. Roda
// pelo agendamento do banco.
//
// Quem está na vez é regra do banco (inscricoes_da_vez), que também tira quem já respondeu.
// O passo é contado antes do envio: duas rodadas ao mesmo tempo não mandam em dobro.
//
// Segurança: só o cron chama, com o segredo interno (ver _shared/seguranca.ts).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { porGrupo } from "../_shared/disparo.ts";
import { servir } from "../_shared/distribuicao.ts";
import { enviarEmail } from "../_shared/email.ts";
import { cronAutorizado, naoAutorizado } from "../_shared/seguranca.ts";
import { preencher, valoresDosRegistros } from "../_shared/textoComVariaveis.ts";

const LOTE = 200;
const HORA_MS = 3_600_000;
/** Espera antes de tentar de novo o mesmo e-mail, em horas. Depois da última, a sequência para. */
const ESPERAS_H = [1, 6];

interface Inscricao {
  id: string;
  org_id: string;
  contact_id: string;
  current_step: number;
  last_sent_at: string | null;
  falhas: number;
  /** Nulo quando o passo ficou sem modelo, ou quando a sequência perdeu passos e já acabou. */
  template_id: string | null;
  passos: number;
}

servir(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (!(await cronAutorizado(req, admin))) return naoAutorizado();
  try {
    const { data, error } = await admin.rpc("inscricoes_da_vez", { p_limite: LOTE });
    if (error) throw new Error(`inscrições não lidas: ${error.message}`);
    const placar = { enviados: 0, falharam: 0, parados: 0 };
    /** Empresas sem conta de e-mail que funcione: o resto da lista delas espera. */
    const semConta = new Set<string>();

    /** Muda a inscrição só se ela ainda está no passo em que foi lida. Diz se mudou. */
    const gravar = async (id: string, passo: number, campos: Record<string, unknown>): Promise<boolean> => {
      const { data: mudou, error: naoMudou } = await admin.from("email_sequence_enrollments")
        .update(campos).eq("id", id).eq("current_step", passo).select("id").maybeSingle();
      if (naoMudou) throw new Error(`inscrição não gravada: ${naoMudou.message}`);
      return !!mudou;
    };

    const { sobraram } = await porGrupo(data as Inscricao[], (i) => i.org_id, async (insc) => {
      if (semConta.has(insc.org_id)) return;
      const agora = new Date().toISOString();
      const parar = async (motivo: string, passo = insc.current_step) => {
        placar.parados++;
        await gravar(insc.id, passo, { status: "stopped", completed_at: agora, motivo });
      };

      const { data: lido } = await admin.from("contacts")
        .select("id, first_name, last_name, email, phone, whatsapp_phone, title, merged_into_id, company:companies(name)")
        .eq("id", insc.contact_id).single();
      if (!lido?.email) return parar("O contato está sem e-mail.");
      if (lido.merged_into_id) return parar("O contato foi unido a outro.");
      const { company, ...contact } = lido;

      const seguinte = Math.min(insc.current_step + 1, insc.passos);
      const reservou = await gravar(insc.id, insc.current_step, {
        current_step: seguinte, last_sent_at: agora, falhas: 0, tentar_em: null, motivo: null,
        ...(seguinte >= insc.passos ? { status: "completed", completed_at: agora } : {}),
      });
      if (!reservou || !insc.template_id) return;

      const { data: modelo } = await admin.from("email_templates").select("subject, body_html").eq("id", insc.template_id).single();
      const valores = valoresDosRegistros({ contact, company: company as unknown as { name: string } | null });
      const envio = await enviarEmail(admin, {
        orgId: insc.org_id, to: contact.email, contactId: contact.id, chaveUnica: `sequencia-${insc.id}-${seguinte}`,
        subject: preencher(modelo?.subject ?? "", valores), html: preencher(modelo?.body_html ?? "", valores, { html: true }),
      });
      // Sem resposta do provedor, o e-mail pode ter saído: não se repete.
      if (envio.ok || envio.incerto) {
        placar.enviados++;
        return;
      }

      placar.falharam++;
      const motivo = envio.motivo ?? "O e-mail não saiu.";
      const falhas = insc.falhas + (envio.daConta ? 0 : 1);
      const espera = ESPERAS_H[Math.max(falhas, 1) - 1];
      if (!espera) return parar(motivo, seguinte);
      const tentar_em = new Date(Date.now() + espera * HORA_MS).toISOString();
      await gravar(insc.id, seguinte, {
        status: "active", completed_at: null, current_step: insc.current_step, last_sent_at: insc.last_sent_at, falhas, motivo, tentar_em,
      });
      if (!envio.daConta) return;
      // A conta de e-mail da empresa não funciona: ninguém dela tenta de novo na próxima hora.
      semConta.add(insc.org_id);
      await admin.from("email_sequence_enrollments").update({ tentar_em }).eq("org_id", insc.org_id).eq("status", "active");
    });
    return Response.json({ ok: true, ...placar, sobraram });
  } catch (e) {
    console.error("[sequence-dispatcher]", e instanceof Error ? e.message : e);
    return Response.json({ error: "As sequências de e-mail não rodaram. Tente de novo." }, { status: 500 });
  }
});
