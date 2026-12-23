// Confere se cada conta de canal continua ligada ao provedor e avisa os
// administradores quando uma cai. Quem grava e decide o aviso é o banco
// (registrar_estado_do_canal): uma vez por queda.
//
// Quem chama: o agendamento, a cada 5 minutos, para todas as contas; ou o
// administrador, no botão "Testar agora", só para as da empresa dele.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { servir } from "../_shared/distribuicao.ts";
import { cronAutorizado } from "../_shared/seguranca.ts";
import { usuarioAtivo } from "../_shared/usuario.ts";
import {
  conferirEvolution, conferirMeta, type ContasNoZernio, type EstadoDaConta, estadoNoZernio, gravarEstado, listarContasNoZernio,
} from "../_shared/saudeCanal.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

/** Contas por rodada, das conferidas há mais tempo para as mais recentes. */
const POR_RODADA = 500;
const AO_MESMO_TEMPO = 10;

interface Conta {
  id: string;
  org_id: string;
  provider: string;
  zernio_account_id: string | null;
  evolution: { id: string; server_url: string; api_key: string; instance_name: string; status: string | null } | null;
  meta: { phone_number_id: string; access_token: string } | null;
}

async function contasLigadas(admin: SupabaseClient, orgId: string | null): Promise<Conta[]> {
  let q = admin.from("channel_accounts")
    .select("id, org_id, provider, zernio_account_id, evolution:evolution_configs(id, server_url, api_key, instance_name, status), meta:meta_configs(phone_number_id, access_token)")
    .eq("is_active", true).order("provider_checked_at", { ascending: true, nullsFirst: true }).limit(POR_RODADA);
  if (orgId) q = q.eq("org_id", orgId);
  const { data, error } = await q;
  if (error) throw new Error(`contas não lidas: ${error.message}`);
  return (data ?? []) as unknown as Conta[];
}

/** Uma lista do Zernio por empresa, pedida uma vez só. */
function listasDoZernio(admin: SupabaseClient) {
  const pedidas = new Map<string, Promise<ContasNoZernio | null>>();
  return (orgId: string) => {
    const lista = pedidas.get(orgId) ?? (async () => {
      const { data } = await admin.from("zernio_configs").select("api_key, profile_id").eq("org_id", orgId).maybeSingle();
      return data ? await listarContasNoZernio(fetch, data as { api_key: string; profile_id: string }) : null;
    })();
    pedidas.set(orgId, lista);
    return lista;
  };
}

/** null quando não dá para saber ou quando o número ainda está sendo conectado. */
async function conferir(admin: SupabaseClient, conta: Conta, listaDoZernio: ReturnType<typeof listasDoZernio>): Promise<EstadoDaConta | null> {
  if (conta.provider === "evolution" && conta.evolution) {
    const { id, status, ...credenciais } = conta.evolution;
    const estado = await conferirEvolution(fetch, credenciais);
    const pareando = status !== "connected" && status !== "disconnected";
    if (estado.estado !== "ok") return pareando ? null : estado;
    // O aviso de que o número conectou pode ter se perdido: a tela ficaria pedindo
    // o QR Code de um número que já funciona.
    if (status !== "connected") {
      await admin.from("evolution_configs")
        .update({ status: "connected", qr_code: null, connected_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id);
    }
    return estado;
  }
  if (conta.provider === "meta_official" && conta.meta) return await conferirMeta(fetch, conta.meta);
  if (conta.provider === "zernio" && conta.zernio_account_id) {
    const lista = await listaDoZernio(conta.org_id);
    return lista && estadoNoZernio(lista, conta.zernio_account_id);
  }
  return null;
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let orgId: string | null = null;
    if (!(await cronAutorizado(req, admin))) {
      const sessao = await usuarioAtivo(req, admin, { exigirAdmin: true });
      if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
      orgId = sessao.usuario.orgId;
    }

    const contas = await contasLigadas(admin, orgId);
    const listaDoZernio = listasDoZernio(admin);
    const resumo = { conferidas: 0, fora: 0, sem_resposta: 0 };
    for (let i = 0; i < contas.length; i += AO_MESMO_TEMPO) {
      await Promise.all(contas.slice(i, i + AO_MESMO_TEMPO).map(async (conta) => {
        const estado = await conferir(admin, conta, listaDoZernio);
        if (!estado) { resumo.sem_resposta++; return; }
        // Quem clicou em "Testar agora" quer saber já, sem esperar a segunda conferência.
        await gravarEstado(admin, conta.id, { ...estado, certo: estado.certo || orgId !== null });
        resumo.conferidas++;
        if (estado.estado !== "ok") resumo.fora++;
      }));
    }
    return json(resumo);
  } catch (err) {
    console.error("[saude]", err instanceof Error ? err.message : err);
    return json({ error: "Não foi possível conferir as conexões agora. Tente de novo." }, 500);
  }
});
