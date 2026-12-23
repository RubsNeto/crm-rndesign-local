import { CANAL } from "../supabase/functions/_shared/marca.ts";
import { antesDoPreparo } from "./distribuicao.server.mjs";
import { semBanco } from "./semBanco.mjs";
import { TELEMETRIA } from "./telemetria.mjs";

const privado = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" };
const vazio = (status) => new Response(null, { status, headers: privado });
// Mesmo se o host entregar o build errado, use o aviso inerte da distribuição.
// A ausência de configuração gera indisponibilidade sem uma segunda leitura.
const indisponivel = async (req) => (await antesDoPreparo(req, {})).resposta;
// Endereços que só programas consultam. Aqui não existem.
const deProgramas = (rota) => rota.startsWith("/.well-known/") || rota.startsWith("/.lovable/mcp");

export async function vinculo(env) {
  const dados = [CANAL, env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PROJECT_ID, env.VITE_SUPABASE_PUBLISHABLE_KEY];
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(dados)));
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join("");
}

function ambiente(env, enviar) {
  const ref = env.VITE_SUPABASE_PROJECT_ID;
  const chave = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const url = env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  const servidor = env.SUPABASE_URL?.replace(/\/$/, "");
  const autoHospedado = env.FLOWCRM_SELF_HOSTED === "true" && env.SUPABASE_PUBLIC_URL?.replace(/\/$/, "") === url;
  if (!chave || chave !== chave.trim() || chave.startsWith("sb_secret_") ||
      [env.SUPABASE_PROJECT_ID, env.SUPABASE_PROJECT_REF].some((id) => id !== undefined && id !== ref) ||
      (env.SUPABASE_PUBLISHABLE_KEY !== undefined && env.SUPABASE_PUBLISHABLE_KEY !== chave) ||
      (!autoHospedado && servidor !== undefined && servidor !== url && servidor !== "https://" + ref + ".supabase.co")) return {};
  const headers = { "content-type": "application/json", apikey: chave };
  if (!chave.startsWith("sb_publishable_")) headers.authorization = "Bearer " + chave;
  return {
    ref, canal: CANAL, url, autoHospedado, projeto: env.LOVABLE_PROJECT_ID, sha: env.LOVABLE_COMMIT_SHA,
    ehApi: (_, rota) => deProgramas(rota),
    cliente: () => ({
      rpc: (nome, args) => ({
        abortSignal: async (signal) => {
          const r = await enviar((autoHospedado && servidor ? servidor : url) + "/rest/v1/rpc/" + nome, {
            method: "POST", redirect: "manual", credentials: "omit", cache: "no-store",
            headers, body: JSON.stringify(args), signal,
          });
          return r.status === 200 ? { data: await r.json(), error: null } : null;
        },
      }),
    }),
  };
}

// A leitura do modo precede a página. Recarga e rota profunda passam pelo mesmo filtro.
// Os dados de login nunca atravessam este servidor. A primeira conta é criada direto no
// serviço de contas, e quem a torna administradora é criar_dono(), no banco.
export async function atender(req, env, pagina, enviar = fetch) {
  try {
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return semBanco();
    const { resposta, preparar } = await antesDoPreparo(req, ambiente(env, enviar));
    if (resposta) {
      // Numa cópia recém-criada, o banco pode chegar depois da página. Ela tenta de novo sozinha.
      if (resposta.status === 503) resposta.headers.set("refresh", "5");
      return resposta;
    }
    if (!["GET", "HEAD"].includes(req.method)) return vazio(405);
    const endereco = new URL(req.url), rota = endereco.pathname;
    if (deProgramas(rota) || rota.startsWith("/api/")) return vazio(404);
    let html = await pagina();
    const marca = 'data-instalacao="bloqueado"';
    if (!html.includes('data-vinculo="' + await vinculo(env) + '"') || html.split(marca).length !== 2)
      return indisponivel(req);
    html = html.replace(marca, 'data-instalacao="' + (preparar ? "normal" : "nova") + '"')
      // WhatsApp, LinkedIn e X só mostram a imagem do link com o endereço completo do site.
      .replaceAll('content="/', 'content="https://' + endereco.host + "/");
    // Só a instalação com dono conta como uso. O modelo não chega a carregar o app.
    if (preparar && TELEMETRIA && env.FLOWCRM_SELF_HOSTED !== "true") html = html.replace("</head>", () => TELEMETRIA + "</head>");
    // O app manda só a origem para outros sites, como o navegador faria sozinho.
    return new Response(req.method === "HEAD" ? null : html, {
      headers: { ...privado, "referrer-policy": "strict-origin-when-cross-origin", "content-type": "text/html; charset=utf-8" },
    });
  } catch {
    return indisponivel(req);
  }
}
