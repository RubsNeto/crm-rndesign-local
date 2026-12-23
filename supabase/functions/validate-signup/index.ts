// Quem pode se cadastrar e o que um link de convite mostra. Chamada sem login
// pela tela /auth; as regras estão em nucleo.ts.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { lerConvite } from "../_shared/convite.ts";
import { servir } from "../_shared/distribuicao.ts";
import { conferirCadastro, type PortasDoCadastro } from "./nucleo.ts";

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
const falha = (oQue: string, e: { code?: string | null } | null) => new Error(`${oQue} (código ${e?.code ?? "sem código"})`);

function portas(admin: SupabaseClient): PortasDoCadastro {
  return {
    async temConta() {
      // Quem errou o e-mail e não confirmou não conta: a tentativa seguinte ainda é a primeira.
      const { data, error } = await admin.rpc("instancia_sem_usuarios");
      if (error) throw falha("não conferiu se há contas", error);
      return data !== true;
    },
    async convite(id) {
      const { data, error } = await admin.rpc("ler_convite", { p_convite: id });
      if (error) throw falha("não leu o convite", error);
      return lerConvite(data);
    },
  };
}

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const r = await conferirCadastro(await req.json().catch(() => null), portas(admin));
    return json(r.corpo, r.status);
  } catch (e) {
    console.error(`[validate-signup] ${e instanceof Error ? e.message : "erro desconhecido"}`);
    return json({ allowed: false, message: "Erro de validação." }, 500);
  }
}, { antesDoDono: true });
