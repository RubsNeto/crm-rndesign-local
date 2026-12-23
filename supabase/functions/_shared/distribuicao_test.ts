// deno test --allow-env --allow-read supabase/functions/_shared/distribuicao_test.ts
import assert from "node:assert/strict";
import { CANAL } from "./marca.ts";
import type * as Modulo from "./distribuicao.ts";

const REF = "testedoflowcrm000000";
const DIRETO = `https://${REF}.supabase.co`;
const LOVABLE = "https://c--11111111-2222-4333-8444-555555555555-prod.lovable.cloud";
const PROJETO = "aaaaaaaa-2222-4333-8444-555555555555";
const VARIAVEIS = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_PROJECT_ID", "SUPABASE_PROJECT_REF", "LOVABLE_PROJECT_ID"] as const;

let pedidos: Request[] = [];
let resposta: () => Response | Promise<Response> = () => Response.json({ modo: "normal" });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  pedidos.push(new Request(url, init));
  return await resposta();
}) as typeof fetch;

/** O ambiente da function e o que o banco responde. */
function cenario(ambiente: Partial<Record<(typeof VARIAVEIS)[number], string>>, corpo: unknown = { modo: "normal" }, status = 200) {
  for (const v of VARIAVEIS) Deno.env.delete(v);
  for (const [v, valor] of Object.entries({ SUPABASE_URL: DIRETO, SUPABASE_ANON_KEY: "chave.publica.jwt", ...ambiente })) Deno.env.set(v, valor);
  pedidos = [];
  resposta = () => Response.json(corpo, { status });
}

/** O módulo guarda que a cópia tem dono: cada teste carrega o seu. */
let carga = 0;
const carregar = () => import(`./distribuicao.ts?teste=${carga++}`) as Promise<typeof Modulo>;

Deno.test("pergunta ao banco pelo id dele e pela marca, sem cache e sem seguir desvio", async () => {
  const { consultarModo } = await carregar();
  cenario({});
  assert.equal(await consultarModo(), "normal");
  const [p] = pedidos;
  assert.equal(p.url, `${DIRETO}/rest/v1/rpc/modo_distribuicao`);
  assert.deepEqual(await p.json(), { p_ref: REF, p_canal: CANAL });
  assert.equal(p.headers.get("authorization"), "Bearer chave.publica.jwt");
  assert.equal(p.headers.get("cache-control"), "no-store");
  assert.equal(p.redirect, "error");

  // A chave publicável nova não é um token.
  cenario({ SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" });
  assert.equal(await consultarModo(), "normal");
  assert.equal(pedidos[0].headers.get("apikey"), "sb_publishable_x");
  assert.equal(pedidos[0].headers.get("authorization"), null);
});

Deno.test("o endereço do Lovable não traz o id do banco: ele precisa estar declarado, e sem contradição", async () => {
  const { consultarModo } = await carregar();
  const casos: [Parameters<typeof cenario>[0], Modulo.Modo][] = [
    [{ SUPABASE_URL: LOVABLE, SUPABASE_PROJECT_ID: REF }, "normal"],
    [{ SUPABASE_URL: LOVABLE }, "indisponivel"],
    [{ SUPABASE_URL: LOVABLE, SUPABASE_PROJECT_ID: REF, SUPABASE_PROJECT_REF: "outrobancoqualquer00" }, "indisponivel"],
    [{ SUPABASE_PROJECT_REF: "outrobancoqualquer00" }, "indisponivel"],
    [{ SUPABASE_URL: "https://banco.exemplo.com" }, "indisponivel"],
    [{ SUPABASE_URL: "" }, "indisponivel"],
    [{ SUPABASE_ANON_KEY: "" }, "indisponivel"],
    [{ SUPABASE_PUBLISHABLE_KEY: "sb_secret_x" }, "indisponivel"],
    [{ LOVABLE_PROJECT_ID: "nao-e-id" }, "indisponivel"],
  ];
  for (const [ambiente, esperado] of casos) {
    cenario(ambiente);
    assert.equal(await consultarModo(), esperado, JSON.stringify(ambiente));
    assert.equal(pedidos.length, esperado === "normal" ? 1 : 0, "sem certeza, a chave não sai");
  }
});

Deno.test("só vale a resposta que o banco dá: o resto é indisponível", async () => {
  const { consultarModo } = await carregar();
  const casos: [unknown, number, string | undefined, Modulo.Modo][] = [
    [{ modo: "nova" }, 200, undefined, "nova"],
    [{ modo: "modelo", projeto: PROJETO }, 200, undefined, "modelo"],
    [{ modo: "modelo", projeto: PROJETO }, 200, PROJETO, "modelo"],
    [{ modo: "modelo", projeto: PROJETO }, 200, "bbbbbbbb-2222-4333-8444-555555555555", "indisponivel"],
    [{ modo: "modelo" }, 200, undefined, "indisponivel"],
    [{ modo: "normal", projeto: PROJETO }, 200, undefined, "indisponivel"],
    [{ modo: "normal", outro: 1 }, 200, undefined, "indisponivel"],
    [{ modo: "qualquer" }, 200, undefined, "indisponivel"],
    [[], 200, undefined, "indisponivel"],
    [null, 200, undefined, "indisponivel"],
    [{ modo: "normal" }, 500, undefined, "indisponivel"],
    [{ code: "PGRST202" }, 404, undefined, "indisponivel"],
  ];
  for (const [corpo, status, projeto, esperado] of casos) {
    cenario(projeto ? { LOVABLE_PROJECT_ID: projeto } : {}, corpo, status);
    assert.equal(await consultarModo(), esperado, JSON.stringify([corpo, status, projeto]));
  }
  cenario({});
  resposta = () => { throw new TypeError("sem rede"); };
  assert.equal(await consultarModo(), "indisponivel");
});

/** Sobe a function com a entrada do projeto e devolve quem a chama. */
async function subir(opcoes?: { antesDoDono?: boolean }) {
  const { servir } = await carregar();
  let entrada: (r: Request) => Response | Promise<Response> = () => { throw new Error("nada foi servido"); };
  Object.defineProperty(Deno, "serve", { configurable: true, value: (f: typeof entrada) => { entrada = f; } });
  let atendidos = 0;
  servir(() => { atendidos += 1; return new Response("feito"); }, opcoes);
  return { chamar: async (method = "POST") => await entrada(new Request(`${DIRETO}/functions/v1/x`, { method })), atendidos: () => atendidos };
}

Deno.test("com dono: atende, e não pergunta de novo", async () => {
  cenario({});
  const f = await subir();
  assert.equal(await (await f.chamar()).text(), "feito");
  resposta = () => Response.json({ modo: "modelo", projeto: PROJETO });
  assert.equal((await f.chamar()).status, 200);
  assert.equal(pedidos.length, 1);
});

Deno.test("modelo, cópia sem dono e banco fora do ar: a function não anda, e diz o que fazer sem termo técnico", async () => {
  const casos: [unknown, number, RegExp][] = [
    [{ modo: "modelo", projeto: PROJETO }, 403, /Faça a sua cópia/],
    [{ modo: "nova" }, 503, /Tente de novo em instantes/],
    [{ erro: 1 }, 503, /Tente de novo em instantes/],
  ];
  for (const [corpo, status, texto] of casos) {
    cenario({}, corpo);
    const f = await subir();
    const r = await f.chamar();
    assert.equal(r.status, status);
    assert.match((await r.json()).error, texto);
    assert.equal(r.headers.get("access-control-allow-origin"), "*");
    assert.equal(r.headers.get("retry-after"), status === 503 ? "2" : null);
    // O navegador pergunta antes de chamar: essa pergunta não depende do banco.
    assert.equal((await f.chamar("OPTIONS")).status, 200);
    assert.equal(f.atendidos(), 1);
    // A recusa não fica guardada: assim que a cópia ganha dono, a mesma function atende.
    resposta = () => Response.json({ modo: "normal" });
    assert.equal((await f.chamar()).status, 200);
  }
});

Deno.test("o cadastro atende a cópia sem dono, e nunca o modelo", async () => {
  cenario({}, { modo: "nova" });
  const f = await subir({ antesDoDono: true });
  assert.equal((await f.chamar()).status, 200);
  // "Sem dono" também não fica guardado.
  resposta = () => Response.json({ modo: "modelo", projeto: PROJETO });
  assert.equal((await f.chamar()).status, 403);
});
