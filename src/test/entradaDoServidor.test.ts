import { describe, expect, it, vi } from "vitest";
import { CANAL } from "@/lib/marca";
import { atender, vinculo } from "../../servidor/entrada.mjs";
import { TELEMETRIA } from "../../servidor/telemetria.mjs";

/* O servidor que entrega a página: pergunta ao banco se aqui é o modelo, uma cópia sem dono ou o CRM de alguém,
   e só abre o app nos dois últimos. O servidor compilado, inteiro, é conferido em _interno/testar_primeiro_acesso.mjs. */

const REF = "abcdefghijklmnopqrst";
const BANCO = `https://${REF}.supabase.co`;
const PROJETO = "22222222-2222-4222-8222-222222222222";
const env = { VITE_SUPABASE_URL: BANCO, VITE_SUPABASE_PROJECT_ID: REF, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ficticia" };

const casca = async () =>
  `<!DOCTYPE html><html data-instalacao="bloqueado" data-vinculo="${await vinculo(env)}"><head><meta property="og:image" content="/previa-flow-crm.png"/></head><body><div id="root"></div></body></html>`;

async function pedir(modo: unknown, { rota = "/", metodo = "GET", ambiente = env as Record<string, string | undefined>, pagina = casca } = {}) {
  const enviar = vi.fn(async () => (modo ? Response.json(modo) : new Response(null, { status: 500 })));
  const r = await atender(
    new Request(`https://crm.exemplo.com.br${rota}`, { method: metodo, headers: { accept: "text/html", cookie: "privada=1" } }),
    ambiente, pagina, enviar as unknown as typeof fetch,
  );
  return { r, html: await r.text(), enviar };
}

describe("o servidor da página", () => {
  it("no modelo, avisa para criar a cópia em qualquer endereço, e o app não sai", async () => {
    for (const rota of ["/", "/auth", "/deals/1", "/f/contato"]) {
      const { r, html } = await pedir({ modo: "modelo", projeto: PROJETO }, { rota });
      expect(r.status).toBe(200);
      expect(html).toContain(`https://lovable.dev/projects/${PROJETO}/remix`);
      expect(html).not.toMatch(/<script|id="root"|data-vinculo/);
    }
  });

  it("na cópia sem dono e na instalação com dono, entrega o app com a decisão", async () => {
    expect((await pedir({ modo: "nova" })).html).toContain('data-instalacao="nova"');
    expect((await pedir({ modo: "normal" })).html).toContain('data-instalacao="normal"');
    expect((await pedir({ modo: "normal" })).r.headers.get("cache-control")).toContain("no-store");
  });

  it("a pergunta ao banco leva só o projeto e o canal, nada de quem visita", async () => {
    const { enviar } = await pedir({ modo: "normal" });
    expect(enviar).toHaveBeenCalledTimes(1);
    const [endereco, pedido] = enviar.mock.calls[0] as unknown as [string, RequestInit];
    expect(endereco).toBe(`${BANCO}/rest/v1/rpc/modo_distribuicao`);
    expect(JSON.parse(String(pedido.body))).toEqual({ p_ref: REF, p_canal: CANAL });
    expect(pedido.headers).toEqual({ "content-type": "application/json", apikey: "sb_publishable_ficticia" });
  });

  it("a instalação própria consulta a API privada e não injeta telemetria", async () => {
    const ambiente = {
      ...env,
      VITE_SUPABASE_URL: "https://crm.exemplo.com.br",
      SUPABASE_PUBLIC_URL: "https://crm.exemplo.com.br",
      SUPABASE_URL: "http://crm_api:8000",
      FLOWCRM_SELF_HOSTED: "true",
    };
    const pagina = async () => `<html data-instalacao="bloqueado" data-vinculo="${await vinculo(ambiente)}"><head></head><body></body></html>`;
    const { r, html, enviar } = await pedir({ modo: "normal" }, { ambiente, pagina });
    expect(r.status).toBe(200);
    expect(html).toContain('data-instalacao="normal"');
    expect(html).not.toContain('data-solution="flow-crm"');
    expect(enviar).toHaveBeenCalledWith("http://crm_api:8000/rest/v1/rpc/modo_distribuicao", expect.anything());
  });

  it("só a instalação com dono conta como uso", async () => {
    // A linha é da Viver de IA: a edição do SUBIDO não mede.
    expect(TELEMETRIA !== "").toBe(CANAL === "via");
    expect((await pedir({ modo: "nova" })).html).not.toContain('data-solution="flow-crm"');
    const { html } = await pedir({ modo: "normal" });
    expect(html.includes('data-solution="flow-crm"')).toBe(CANAL === "via");
    expect(html).toContain(`${TELEMETRIA}</head>`);
  });

  it("a imagem do link sai com o endereço completo do site", async () => {
    expect((await pedir({ modo: "normal" })).html).toContain('content="https://crm.exemplo.com.br/previa-flow-crm.png"');
  });

  it("sem resposta do banco, não abre o app: avisa e tenta de novo sozinho", async () => {
    const { r, html } = await pedir(null);
    expect([r.status, r.headers.get("refresh")]).toEqual([503, "5"]);
    expect(html).toContain("Aguarde alguns segundos");
    expect(html).not.toMatch(/<script|data-vinculo/);
  });

  it("compilado antes de o banco da cópia existir, diz para publicar de novo e não pergunta nada", async () => {
    const { r, html, enviar } = await pedir({ modo: "normal" }, { ambiente: {} });
    expect([r.status, r.headers.get("refresh")]).toEqual([503, "5"]);
    expect(html).toContain("Publish");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("página de outro banco não abre", async () => {
    const outra = { ...env, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_outra" };
    expect((await pedir({ modo: "normal" }, { ambiente: outra })).r.status).toBe(503);
    expect((await pedir({ modo: "normal" }, { ambiente: { ...env, SUPABASE_URL: "https://zzzzzzzzzzzzzzzzzzzz.supabase.co" } })).r.status).toBe(503);
  });

  it("endereço de programa não existe, e só se lê a página", async () => {
    expect((await pedir({ modo: "normal" }, { rota: "/api/teste" })).r.status).toBe(404);
    expect((await pedir({ modo: "normal" }, { rota: "/.well-known/oauth-protected-resource" })).r.status).toBe(404);
    expect((await pedir({ modo: "normal" }, { metodo: "PUT" })).r.status).toBe(405);
    expect((await pedir({ modo: "normal" }, { metodo: "HEAD" })).html).toBe("");
  });
});
