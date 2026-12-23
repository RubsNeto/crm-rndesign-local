import { atender } from "../servidor/entrada.mjs";
import { consumeLastCapturedError } from "./lib/error-capture";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

// O host entrega os arquivos publicados antes de chamar este servidor. O que chega aqui com
// endereço de arquivo não existe nesta versão. Sem o 404, o navegador guardaria a página no
// lugar dele, porque o Nitro manda guardar por um ano o que sai de /assets/.
const RECURSO = /^\/assets(?:\/|$)|\.(?:js|css|png|svg|jpe?g|webp|ico|woff2?|mp4|txt|webmanifest)$/i;

let serverEntry: ServerEntry | undefined;

// Cache the loaded module, not the pending import: on Workers a promise shared across
// requests never settles if the request that created it is cancelled.
async function getServerEntry(): Promise<ServerEntry> {
  if (serverEntry) return serverEntry;
  const m = await import("@tanstack/react-start/server-entry");
  serverEntry = (m.default ?? m) as ServerEntry;
  return serverEntry;
}

// A casca é igual em todo endereço, e quem lê a rota é o React Router no navegador. Pedir
// sempre "/" evita os redirecionamentos e as recusas do roteador do TanStack.
async function casca(request: Request, env: unknown, ctx: unknown): Promise<string> {
  const entry = await getServerEntry();
  const pagina = new Request(new URL("/", request.url), { headers: { accept: "text/html" } });
  const response = await entry.fetch(pagina, env, ctx);
  if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("text/html")) {
    console.error(consumeLastCapturedError() ?? new Error(`Casca indisponível: ${response.status}`));
    throw new Error("A página do Flow CRM não está disponível.");
  }
  return response.text();
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    if (["GET", "HEAD"].includes(request.method) && RECURSO.test(new URL(request.url).pathname)) {
      return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
    }
    const ambiente = typeof process === "undefined" ? undefined : process.env;
    return atender(request, {
      ...__FLOWCRM_PUBLICO__,
      SUPABASE_URL: ambiente?.["SUPABASE_URL"],
      SUPABASE_PUBLIC_URL: ambiente?.["SUPABASE_PUBLIC_URL"],
      FLOWCRM_SELF_HOSTED: ambiente?.["FLOWCRM_SELF_HOSTED"],
      SUPABASE_PROJECT_ID: ambiente?.["SUPABASE_PROJECT_ID"],
      SUPABASE_PROJECT_REF: ambiente?.["SUPABASE_PROJECT_REF"],
      SUPABASE_PUBLISHABLE_KEY: ambiente?.["SUPABASE_PUBLISHABLE_KEY"],
      LOVABLE_PROJECT_ID: ambiente?.["LOVABLE_PROJECT_ID"],
    }, () => casca(request, env, ctx));
  },
};
