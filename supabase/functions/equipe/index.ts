// Ações do admin sobre a equipe (achado S11): convidar, aprovar, rejeitar,
// desativar (passando os clientes adiante), reativar, trocar papel, gerente e
// canais de alguém da mesma empresa. As regras estão em nucleo.ts; aqui só o
// banco (service role) e o Auth.
//
// POST { acao, user_id, papel?, canais?, gerente_id?, herdeiro?, participa? },
// { acao: "convidar", email, papel, gerente_id? } ou
// { acao: "cancelar_convite", convite_id }, com o JWT de um admin ativo.
// Desativar e rejeitar também bloqueiam o login no Auth (ban_duration);
// reativar e aprovar quem foi recusado liberam.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { servir } from "../_shared/distribuicao.ts";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { executarEquipe, RecusaDaEquipe, type FuncaoNoCRM, type PortasEquipe, type Repasse } from "./nucleo.ts";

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

/** Erro sem dado pessoal: só o código (a mensagem pode trazer nome ou e-mail). */
function falha(oQue: string, e: { code?: string | null } | null): Error {
  return new Error(`${oQue} (código ${e?.code ?? "sem código"})`);
}

/** P0001 é a recusa que a função do banco escreveu para a pessoa ler. */
function daFuncao(oQue: string, e: { code?: string | null; message?: string } | null): void {
  if (!e) return;
  if (e.code === "P0001" && e.message) throw new RecusaDaEquipe(e.message);
  throw falha(oQue, e);
}

/** Ids por consulta no `in()`: mantém a URL curta. */
const BLOCO = 200;

function portas(admin: SupabaseClient): PortasEquipe {
  return {
    async alvo(userId) {
      const { data, error } = await admin.from("profiles")
        .select("org_id, is_active, is_approved, crm_role").eq("id", userId).maybeSingle();
      if (error) throw falha("não leu o perfil", error);
      if (!data) return null;
      return {
        orgId: typeof data.org_id === "string" ? data.org_id : null,
        ativo: data.is_active === true,
        aprovado: data.is_approved === true,
        funcao: (data.crm_role as FuncaoNoCRM | null) ?? null,
      };
    },
    async adminsAtivos(orgId) {
      const { data: ativos, error } = await admin.from("profiles").select("id").eq("org_id", orgId).eq("is_active", true);
      if (error) throw falha("não leu a equipe", error);
      const ids = (ativos ?? []).map((p) => p.id as string);
      let total = 0;
      for (let i = 0; i < ids.length; i += BLOCO) {
        const { data: papeis, error: e2 } = await admin.from("user_roles")
          .select("user_id").eq("role", "admin").in("user_id", ids.slice(i, i + BLOCO));
        if (e2) throw falha("não leu os papéis", e2);
        total += new Set((papeis ?? []).map((r) => r.user_id as string)).size;
      }
      return total;
    },
    async atualizarPerfil(userId, orgId, campos) {
      // `.select("id")`: UPDATE que não achou a linha volta vazio, e isso é falha.
      const { data, error } = await admin.from("profiles")
        .update({ ...campos, updated_at: new Date().toISOString() })
        .eq("id", userId).eq("org_id", orgId)
        .select("id");
      if (error) throw falha("não gravou o perfil", error);
      return Array.isArray(data) && data.length > 0;
    },
    async aprovar(orgId, userId) {
      // O e-mail do convite se confere com o do Auth: o do perfil a própria pessoa muda.
      const { data, error: doAuth } = await admin.auth.admin.getUserById(userId);
      if (doAuth && doAuth.status !== 404) throw falha("não leu a conta no Auth", doAuth);
      const { error } = await admin.rpc("aprovar_pessoa", {
        p_org: orgId, p_user: userId, p_email: data?.user?.email ?? null,
      });
      daFuncao("não aprovou", error);
    },
    async definirPapel(orgId, userId, { papel, crmRole }) {
      const { error } = await admin.rpc("definir_papel", {
        p_org: orgId, p_user: userId, p_papel: papel, p_crm_role: crmRole,
      });
      daFuncao("não trocou o papel", error);
    },
    async tirarDaEquipe(orgId, userId, repassar, para) {
      const { data, error } = await admin.rpc("tirar_da_equipe", {
        p_org: orgId, p_user: userId, p_repassar: repassar, p_para: para,
      });
      daFuncao("não desativou", error);
      return (data as Repasse | null) ?? null;
    },
    async repassar(orgId, de, para) {
      const { data, error } = await admin.rpc("repassar_carteira", { p_org: orgId, p_de: de, p_para: para });
      daFuncao("não passou a carteira", error);
      return (data as Repasse | null) ?? {};
    },
    async convidar(orgId, por, email, { papel, crmRole }, gerente) {
      const { data, error } = await admin.rpc("criar_convite", {
        p_org: orgId, p_por: por, p_email: email, p_papel: papel, p_crm_role: crmRole, p_gerente: gerente,
      });
      daFuncao("não criou o convite", error);
      return data as string;
    },
    async criarContaConvidada(convite, email, nome, senha) {
      const { data, error } = await admin.auth.admin.createUser({
        email, password: senha, email_confirm: true, user_metadata: { full_name: nome, convite },
      });
      if (error || !data.user) throw falha("não criou a conta", error);
      const { data: aceito, error: erroConvite } = await admin.rpc("aceitar_convite", {
        p_convite: convite, p_user: data.user.id, p_email: email,
      });
      if (erroConvite || aceito !== true) {
        await admin.auth.admin.deleteUser(data.user.id);
        throw falha("não liberou a conta", erroConvite);
      }
    },
    async cancelarConvite(orgId, convite) {
      const { data, error } = await admin.from("convites")
        .update({ cancelado_em: new Date().toISOString() })
        .eq("id", convite).eq("org_id", orgId).is("aceito_em", null).is("cancelado_em", null)
        .select("id");
      if (error) throw falha("não cancelou o convite", error);
      return Array.isArray(data) && data.length > 0;
    },
    async banir(userId, duracao) {
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: duracao });
      if (!error) return "ok";
      const e = error as { status?: number; code?: string };
      if (e.status === 404 || e.code === "user_not_found") return "sumiu";
      console.error(`[equipe] Auth recusou o ban (status ${e.status ?? "?"}, código ${e.code ?? "?"})`);
      throw new Error("auth");
    },
  };
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const sessao = await usuarioAtivo(req, admin, { exigirAdmin: true });
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);

    let entrada: unknown;
    try {
      entrada = await req.json();
    } catch {
      return json({ error: "Pedido inválido." }, 400);
    }

    const r = await executarEquipe(sessao.usuario, entrada, portas(admin));
    if (r.status >= 500) console.error(`[equipe] ${String((entrada as { acao?: unknown })?.acao)} → ${r.status}`);
    return json(r.corpo, r.status);
  } catch (e) {
    console.error(`[equipe] erro: ${e instanceof Error ? e.message : "desconhecido"}`);
    return json({ error: "Não deu para atualizar a conta agora. Tente de novo em instantes." }, 500);
  }
});
