// A entrada de toda function. O modelo que é copiado não atende ninguém, e a cópia que ainda não
// tem dono só atende o cadastro dele. Quem sabe em que ponto a cópia está é o banco
// (modo_distribuicao): em qualquer dúvida, a function não anda.
import { ambiente } from "./ambiente.ts";
import { CANAL } from "./marca.ts";

export type Modo = "normal" | "nova" | "modelo" | "indisponivel";
type Atender = (req: Request) => Response | Promise<Response>;

const PRAZO_MS = 5000;
const REF = /^[a-z0-9]{20}$/;

const ehId = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v) && v !== "00000000-0000-0000-0000-000000000000";

/** O id do banco. O endereço do Lovable não o traz: aí ele precisa estar declarado, e sem contradição. */
function refDoBanco(url: string): string | null {
  if (ambiente("RN_CRM_LOCAL") === "true" && url === "http://kong:8000") return "rncrmlocal0000000000";
  const direto = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(url)?.[1];
  const autoHospedado = ambiente("FLOWCRM_SELF_HOSTED") === "true" &&
    /^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(ambiente("SUPABASE_PUBLIC_URL") ?? "") &&
    (url === ambiente("SUPABASE_PUBLIC_URL") || url === "http://api-gw:8000");
  if (!autoHospedado && !direto && !ehId(/^https:\/\/c--([a-f0-9-]{36})(?:-prod)?\.lovable\.cloud\/?$/.exec(url)?.[1])) return null;
  const declarados = [ambiente("SUPABASE_PROJECT_ID"), ambiente("SUPABASE_PROJECT_REF")].filter((v) => v !== undefined);
  const ref = direto ?? declarados[0];
  return ref && REF.test(ref) && declarados.every((v) => v === ref) ? ref : null;
}

function lerModo(dados: unknown, projeto: string | undefined): Modo {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return "indisponivel";
  const { modo, projeto: doBanco, ...resto } = dados as Record<string, unknown>;
  if (Object.keys(resto).length > 0) return "indisponivel";
  if (modo === "normal" || modo === "nova") return doBanco === undefined ? modo : "indisponivel";
  return modo === "modelo" && ehId(doBanco) && (projeto === undefined || projeto === doBanco) ? "modelo" : "indisponivel";
}

/** Só lê: não abre sessão, não cadastra e não prepara nada. O prazo cobre também o corpo da resposta. */
export async function consultarModo(): Promise<Modo> {
  const url = ambiente("SUPABASE_URL") ?? "";
  const chave = ambiente("SUPABASE_PUBLISHABLE_KEY") || ambiente("SUPABASE_ANON_KEY") || "";
  const projeto = ambiente("LOVABLE_PROJECT_ID");
  const ref = refDoBanco(url);
  if (!ref || !chave || chave.startsWith("sb_secret_") || (projeto !== undefined && !ehId(projeto))) return "indisponivel";
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/modo_distribuicao`, {
      method: "POST",
      headers: {
        apikey: chave, "Content-Type": "application/json", "Cache-Control": "no-store",
        // A chave publicável não é um token: vai só em apikey.
        ...(chave.startsWith("sb_publishable_") ? {} : { Authorization: `Bearer ${chave}` }),
      },
      body: JSON.stringify({ p_ref: ref, p_canal: CANAL }),
      redirect: "error",
      signal: AbortSignal.timeout(PRAZO_MS),
    });
    if (r.status === 200) return lerModo(await r.json(), projeto);
    await r.body?.cancel();
  } catch {
    // Sem repassar o erro: ele traria o endereço e a chave.
  }
  return "indisponivel";
}

/** Com dono, a cópia nunca mais vira modelo: a resposta vale enquanto esta function estiver no ar. */
let temDono = false;

async function recusa(antesDoDono: boolean): Promise<Response | null> {
  if (temDono) return null;
  const modo = await consultarModo();
  if (modo === "normal") temDono = true;
  if (temDono || (modo === "nova" && antesDoDono)) return null;
  const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "private, no-store", "Content-Type": "application/json" };
  return modo === "modelo"
    ? new Response(JSON.stringify({ error: "Este é o modelo do CRM. Faça a sua cópia para usar." }), { status: 403, headers })
    : new Response(JSON.stringify({ error: "O CRM ainda não está pronto. Tente de novo em instantes." }), { status: 503, headers: { ...headers, "Retry-After": "2" } });
}

/** O `Deno.serve` das functions deste projeto. `antesDoDono`: atende também a cópia sem nenhuma conta. */
export function servir(atender: Atender, { antesDoDono = false } = {}) {
  return Deno.serve(async (req: Request) =>
    (req.method === "OPTIONS" ? null : await recusa(antesDoDono)) ?? await atender(req));
}
