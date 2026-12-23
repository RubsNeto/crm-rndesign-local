// Modelos de mensagem do WhatsApp: listar e criar, nos dois provedores oficiais.
//
// A Meta não permite mensagem livre para abrir conversa de negócio: campanhas e
// reengajamento fora da janela de 24h só saem por modelo aprovado. Esta função
// centraliza isso para que o CRM não dependa do Business Manager.
//
//   action=list   → devolve os modelos do número, já normalizados
//   action=create → manda um modelo novo para aprovação
//
// `conta` diz de qual número: cada um tem os seus modelos. Sem ela, vale o provedor
// oficial de uma conta ativa (Meta antes do Zernio):
//   meta_official → Graph API, em /{business_account_id}/message_templates
//   zernio        → API do Zernio, em /v1/whatsapp/templates (precisa do accountId)
//
// A Evolution não tem modelos (é API não oficial) e é recusada explicitamente.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { carregarConta } from "../_shared/canal.ts";
import { servir } from "../_shared/distribuicao.ts";
import { MSG_SO_ADMIN, usuarioAtivo } from "../_shared/usuario.ts";
import { acessoAosTemplates, contarParametros, listarTemplates, quantasVariaveis } from "../_shared/templateWhatsapp.ts";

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

servir(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Conta ativa e aprovada de uma empresa; a org vem do perfil.
    const sessao = await usuarioAtivo(req, admin);
    if (!sessao.ok) return json({ error: sessao.erro }, sessao.status);
    const { orgId } = sessao.usuario;

    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action ?? "list");
    // Criar manda o modelo para aprovação no WhatsApp da empresa: só admin,
    // como na tela. Listar segue aberto a quem é da empresa.
    if (action === "create" && !sessao.usuario.ehAdmin) return json({ error: MSG_SO_ADMIN }, 403);

    // Com vários números, o provedor oficial é o de uma conta ativa (Meta antes
    // do Zernio). messaging_config.provider só vale para quem ainda não tem conta.
    const contaPedida = typeof payload.conta === "string" ? await carregarConta(admin, payload.conta, orgId) : null;
    if (payload.conta && contaPedida?.channel !== "whatsapp") {
      return json({ error: "Este número não está mais ligado. Veja em Configurações > Canais." }, 400);
    }
    const [{ data: contas }, { data: messaging }] = await Promise.all([
      admin.from("channel_accounts").select("provider").eq("org_id", orgId).eq("is_active", true)
        .in("provider", ["meta_official", "zernio"]),
      admin.from("messaging_config").select("provider").eq("org_id", orgId).maybeSingle(),
    ]);
    const oficiais = new Set(((contas ?? []) as { provider: string }[]).map((c) => c.provider));
    const provider = contaPedida ? contaPedida.provider
      : oficiais.has("meta_official") ? "meta_official"
      : oficiais.has("zernio") ? "zernio"
      : (messaging?.provider as string | undefined);

    if (provider === "evolution") {
      return json({
        error: "A Evolution API não usa modelos. Eles existem só na API oficial da Meta e no Zernio.",
      }, 400);
    }
    if (provider !== "meta_official" && provider !== "zernio") {
      return json({ error: "Conecte a API oficial da Meta ou o Zernio para usar modelos." }, 400);
    }

    const acesso = await acessoAosTemplates(admin, orgId, provider, contaPedida);
    if ("erro" in acesso) return json({ error: acesso.erro }, 400);
    const { createUrl, headers, extraCreateFields, componentCase } = acesso;

    // ---- list ----
    if (action === "list") {
      const lista = await listarTemplates(acesso);
      if ("erro" in lista) return json({ error: lista.erro }, 400);
      return json({ provider, templates: lista.templates });
    }

    // ---- create ----
    if (action === "create") {
      const name = String(payload.name ?? "").trim();
      const category = String(payload.category ?? "UTILITY").toUpperCase();
      const language = String(payload.language ?? "").trim();
      const bodyText = String(payload.body_text ?? "").trim();
      const footerText = String(payload.footer_text ?? "").trim();
      const exampleParams = Array.isArray(payload.example_params)
        ? (payload.example_params as unknown[]).map((v) => String(v))
        : [];

      if (!/^[a-z][a-z0-9_]*$/.test(name)) {
        return json({
          error: "Nome inválido. Use só letras minúsculas, números e o sublinhado (_), começando por uma letra.",
        }, 400);
      }
      if (!language) return json({ error: "Informe o idioma do modelo (ex.: pt_BR)." }, 400);
      if (!bodyText) return json({ error: "Escreva o texto do modelo." }, 400);
      if (!["AUTHENTICATION", "MARKETING", "UTILITY"].includes(category)) {
        return json({ error: "Categoria inválida." }, 400);
      }

      // A Meta exige valores de exemplo para cada placeholder posicional do corpo.
      const expected = contarParametros(bodyText);
      if (expected !== exampleParams.length) {
        return json({
          error: `O texto tem ${quantasVariaveis(expected)}, mas ${exampleParams.length} com exemplo. Preencha o exemplo de cada uma.`,
        }, 400);
      }

      const t = (s: string) => (componentCase === "upper" ? s.toUpperCase() : s.toLowerCase());
      const components: Record<string, unknown>[] = [
        {
          type: t("body"),
          text: bodyText,
          ...(expected > 0 ? { example: { body_text: [exampleParams] } } : {}),
        },
      ];
      if (footerText) components.push({ type: t("footer"), text: footerText });

      const resp = await fetch(createUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...extraCreateFields, name, category, language, components }),
      });

      const result = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const detail = result?.error?.error_user_msg
          ?? result?.error?.message
          ?? result?.error
          ?? JSON.stringify(result).slice(0, 200);
        return json({ error: `O modelo foi recusado: ${detail}` }, 400);
      }

      // Meta devolve o objeto na raiz; Zernio, dentro de `template`.
      const created = (result.template ?? result) as Record<string, unknown>;
      return json({
        ok: true,
        provider,
        template: {
          id: created.id ?? null,
          name: created.name ?? name,
          // Modelo da biblioteca já nasce aprovado; o escrito pela empresa entra em revisão.
          status: String(created.status ?? "PENDING").toUpperCase(),
          category: String(created.category ?? category).toUpperCase(),
          language: String(created.language ?? language),
        },
      });
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Erro inesperado" }, 500);
  }
});
