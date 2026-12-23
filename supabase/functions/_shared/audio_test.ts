// deno test --allow-env --allow-read supabase/functions/_shared/audio_test.ts
import assert from "node:assert/strict";
import { baixarBinario } from "./audio.ts";

interface Pedido { url: string; chave: string | null }

/** Troca a rede e o DNS do runtime. `dns`: os IPs por nome; quem não está nele não existe. */
async function com(
  { responder, dns = {} }: { responder: (url: string) => Response; dns?: Record<string, string[]> },
  rodar: (pedidos: Pedido[]) => Promise<void>,
) {
  const antes = { fetch: globalThis.fetch, dns: Deno.resolveDns };
  const pedidos: Pedido[] = [];
  globalThis.fetch = ((url: string, init: RequestInit) => {
    assert.equal(init.redirect, "manual");
    pedidos.push({ url, chave: new Headers(init.headers).get("authorization") });
    return Promise.resolve(responder(url));
  }) as typeof fetch;
  Deno.resolveDns = ((nome: string, tipo: string) =>
    dns[nome] && tipo === "A" ? Promise.resolve(dns[nome]) : Promise.reject(new Error("sem registro"))) as typeof Deno.resolveDns;
  try {
    await rodar(pedidos);
  } finally {
    globalThis.fetch = antes.fetch;
    Deno.resolveDns = antes.dns;
  }
}

const CHAVE = { Authorization: "Bearer segredo" };
const arquivo = () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
const vaiPara = (location: string) => new Response(null, { status: 302, headers: { location } });

Deno.test("baixa o arquivo com a chave do provedor", async () => {
  await com({ responder: arquivo }, async (pedidos) => {
    const baixado = await baixarBinario("https://cdn.provedor.com/foto", CHAVE);
    assert.deepEqual([[...baixado!.bytes], baixado!.mimetype], [[1, 2, 3], "image/png"]);
    assert.deepEqual(pedidos, [{ url: "https://cdn.provedor.com/foto", chave: "Bearer segredo" }]);
  });
});

for (const url of [
  "http://cdn.provedor.com/foto", "https://169.254.169.254/latest", "https://2130706433/", "https://10.0.0.5.nip.io/foto",
  "https://[::1]/foto", "https://usuario:senha@cdn.provedor.com/foto", "https://cdn.provedor.com:8443/foto", "sem endereço",
]) {
  Deno.test(`SEG-14: ${url} é recusado sem chamar a rede`, async () => {
    await com({ responder: arquivo }, async (pedidos) => {
      assert.equal(await baixarBinario(url, CHAVE), null);
      assert.deepEqual(pedidos, []);
    });
  });
}

Deno.test("SEG-14: nome que o DNS leva para a rede interna é recusado sem chamar a rede", async () => {
  await com({ responder: arquivo, dns: { "cdn.provedor.com": ["10.0.0.5"] } }, async (pedidos) => {
    assert.equal(await baixarBinario("https://cdn.provedor.com/foto", CHAVE), null);
    assert.deepEqual(pedidos, []);
  });
});

Deno.test("SEG-14: o provedor manda para o armazenamento dele, e a chave não vai junto", async () => {
  const responder = (url: string) =>
    url === "https://api.provedor.com/midia/1" ? vaiPara("/midia/1/final")
    : url === "https://api.provedor.com/midia/1/final" ? vaiPara("https://arquivos.outro.com/1?assinatura=x")
    : arquivo();
  await com({ responder }, async (pedidos) => {
    assert.equal((await baixarBinario("https://api.provedor.com/midia/1", CHAVE))?.mimetype, "image/png");
    assert.deepEqual(pedidos, [
      { url: "https://api.provedor.com/midia/1", chave: "Bearer segredo" },
      { url: "https://api.provedor.com/midia/1/final", chave: "Bearer segredo" },
      { url: "https://arquivos.outro.com/1?assinatura=x", chave: null },
    ]);
  });
});

Deno.test("SEG-14: redirecionamento para dentro da rede não é seguido", async () => {
  await com({ responder: () => vaiPara("https://169.254.169.254/latest") }, async (pedidos) => {
    assert.equal(await baixarBinario("https://cdn.provedor.com/foto", CHAVE), null);
    assert.equal(pedidos.length, 1);
  });
});

Deno.test("SEG-14: redirecionamento em laço para depois de três saltos", async () => {
  await com({ responder: (url) => vaiPara(`${url}x`) }, async (pedidos) => {
    assert.equal(await baixarBinario("https://cdn.provedor.com/foto"), null);
    assert.equal(pedidos.length, 4);
  });
});

Deno.test("arquivo que sumiu devolve null", async () => {
  await com({ responder: () => new Response("", { status: 404 }) }, async () => {
    assert.equal(await baixarBinario("https://cdn.provedor.com/foto"), null);
  });
});
