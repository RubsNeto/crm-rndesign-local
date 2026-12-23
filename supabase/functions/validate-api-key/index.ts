import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { usuarioAtivo } from "../_shared/usuario.ts";
import { modeloDaTarefa } from "../_shared/ai.ts";
import { conferirChaveAnthropic, SERVICO_DA_ANTHROPIC } from "../_shared/chaveAnthropic.ts";
import { servir } from "../_shared/distribuicao.ts";
import { TETOS, dentroDosTetos, reservarNoBanco } from "../_shared/limite.ts";
import { chaveConfigurada, respostaDaConferencia, respostaDaElevenLabs, SEM_TESTE } from "./nucleo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Testa a chave da empresa para um serviço. Anthropic: um pedido mínimo de
// verdade ao modelo das respostas (valid, valid com aviso, invalid ou error).
// ElevenLabs: endpoint barato de checagem. Nos outros não há teste, e a resposta
// diz isso (a tela só oferece "Testar" onde há: _shared/servicosDoCofre.ts). Sem
// chave (ou removida): "unconfigured".
servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    // Ativo, aprovado e com org (_shared/usuario.ts). A resposta mantém o formato { status }.
    const sessao = await usuarioAtivo(req, admin);
    if (!sessao.ok) return new Response(JSON.stringify({ status: "error", error: sessao.erro }), {
      status: sessao.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    const { orgId, userId } = sessao.usuario;

    const { service_name } = await req.json().catch(() => ({}));
    if (typeof service_name !== "string" || !service_name) return new Response(JSON.stringify({ status: "error" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    // A chave que o sistema de fato usa: a da org (linha ativa mais recente),
    // pela mesma RPC do resto do código. Sem chave ou apagada: "unconfigured".
    const { data: valor, error: erroLeitura } = await admin.rpc("get_org_api_key", { _org_id: orgId, _service: service_name });
    if (erroLeitura) {
      console.error(`validate-api-key: falha ao ler a chave (${erroLeitura.code ?? "sem código"})`);
      return new Response(JSON.stringify({ status: "error", error: "Não deu para ler a chave agora. Tente de novo em instantes." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const chave = chaveConfigurada(valor);
    if (!chave) {
      return new Response(JSON.stringify({ status: "unconfigured" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Anthropic: confere de verdade. Nada da chave nem do erro vai para o log.
    if (service_name === SERVICO_DA_ANTHROPIC) {
      // O teste é um pedido de verdade na conta da empresa: conta nos tetos de
      // IA (pessoa e empresa), para ninguém gastar o limite da conta testando
      // em laço. Passou do teto: não testa, e a tela mostra o motivo.
      const teto = await dentroDosTetos([TETOS.iaPessoa(orgId, userId), TETOS.iaEmpresa(orgId)], reservarNoBanco(admin));
      if (!teto.ok) {
        return new Response(JSON.stringify({ status: "error", aviso: teto.erro }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const conferencia = await conferirChaveAnthropic(chave, { fetch, modelo: modeloDaTarefa("anthropic", "chat") });
      return new Response(JSON.stringify(respostaDaConferencia(conferencia)), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validação real por serviço quando existe um endpoint barato de checagem.
    if (service_name === "elevenlabs") {
      // As vozes, e não os dados da conta: é o que o CRM usa, e a chave restrita tem permissão por área.
      const [http, corpo] = await fetch("https://api.elevenlabs.io/v2/voices?page_size=1", {
        headers: { "xi-api-key": chave },
        signal: AbortSignal.timeout(10_000),
      }).then(async (resp) => [resp.status, await resp.text()] as const).catch(() => [null, ""] as const);
      return new Response(JSON.stringify(respostaDaElevenLabs(http, corpo)), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(SEM_TESTE), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (_e) {
    return new Response(JSON.stringify({ status: "error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
