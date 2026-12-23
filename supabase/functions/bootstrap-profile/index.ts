// Deixa pronta a conta de quem acabou de se cadastrar ou de confirmar o e-mail:
// perfil, papel e convite. As regras estão em nucleo.ts; aqui, o Auth e o banco.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { idDoConvite } from "../_shared/convite.ts";
import { servir } from "../_shared/distribuicao.ts";
import { tokenDoHeader } from "../_shared/usuario.ts";
import { prepararConta, type Conta, type Papel, type PortasDaConta } from "./nucleo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Erro sem dado pessoal: só o código do banco. */
function conferir(oQue: string, e: { code?: string | null } | null) {
  if (e) throw new Error(`${oQue} (código ${e.code ?? "sem código"})`);
}

function portas(admin: SupabaseClient): PortasDaConta {
  return {
    async perfil(id) {
      const { data, error } = await admin.from("profiles").select("is_approved, is_active, crm_role").eq("id", id).maybeSingle();
      conferir("não leu o perfil", error);
      return data ? { is_approved: data.is_approved === true, is_active: data.is_active === true, temFuncao: !!data.crm_role } : null;
    },
    async papel(id) {
      const { data, error } = await admin.from("user_roles").select("role").eq("user_id", id).order("role").limit(1);
      conferir("não leu o papel", error);
      return (data?.[0]?.role as Papel | undefined) ?? null;
    },
    async criarDono(conta) {
      const { data, error } = await admin.rpc("criar_dono", { p_user: conta.id, p_nome: conta.nome });
      conferir("não conferiu a primeira conta", error);
      return data === true;
    },
    async exigeAprovacao() {
      const { data, error } = await admin.from("project_config")
        .select("value").eq("key", "require_account_approval").maybeSingle();
      conferir("não leu a configuração", error);
      return data ? data.value === "true" : null;
    },
    async criarPerfil(conta, aprovado) {
      const { error } = await admin.from("profiles").upsert(
        { id: conta.id, full_name: conta.nome, email: conta.email, is_approved: aprovado },
        { onConflict: "id", ignoreDuplicates: true },
      );
      conferir("não criou o perfil", error);
    },
    async gravarPapel(id, papel) {
      const { error } = await admin.from("user_roles")
        .upsert({ user_id: id, role: papel }, { onConflict: "user_id,role", ignoreDuplicates: true });
      conferir("não gravou o papel", error);
    },
    async aceitarConvite(convite, conta) {
      const { data, error } = await admin.rpc("aceitar_convite", {
        p_convite: convite, p_user: conta.id, p_email: conta.email,
      });
      conferir("não aplicou o convite", error);
      return data === true;
    },
  };
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const token = tokenDoHeader(req.headers.get("Authorization"));
    if (!token) return json({ error: "Missing auth" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: "Invalid token" }, 401);

    const meta = data.user.user_metadata as Record<string, unknown> | undefined;
    const conta: Conta = {
      id: data.user.id,
      email: data.user.email ?? "",
      nome: typeof meta?.full_name === "string" && meta.full_name.trim() ? meta.full_name.trim() : "Usuário",
      emailConfirmado: !!data.user.email_confirmed_at,
      convite: idDoConvite(meta?.convite),
    };
    return json(await prepararConta(conta, portas(admin)));
  } catch (e) {
    console.error(`[bootstrap-profile] ${e instanceof Error ? e.message : "erro desconhecido"}`);
    return json({ error: "Não deu para preparar a sua conta agora. Tente de novo em instantes." }, 500);
  }
});
