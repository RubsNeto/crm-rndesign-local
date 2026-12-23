/**
 * Roda uma edge function inteira num teste do Deno, sem rede: o `Deno.serve` só guarda o que ela
 * serve, e o `fetch` responde por um banco de mentira com as regras do PostgREST (filtros, `single`,
 * chave única, corte em 1.000 linhas).
 *
 *   const servir = await carregarFunction(() => import("./index.ts"));
 *   const banco = usarBanco({ deals: [{ id: "d1", status: "lost" }] });
 *   const { status, corpo } = await servir({ action: "ping" }, { Authorization: "Bearer x" });
 */
export type Linha = Record<string, unknown>;
export interface PedidoHttp {
  metodo: string;
  tabela: string;
  params: URLSearchParams;
  corpo: unknown;
}
interface Opcoes {
  /** As colunas que não se repetem, por tabela: { webhook_inbound_logs: [["key_id", "idempotency_key"]] }. */
  unicas?: Record<string, string[][]>;
  /** As funções do banco. */
  rpcs?: Record<string, (args: Linha) => unknown>;
  /** Uma falha do banco: o código e a mensagem crua, em inglês, como ele manda. */
  falhar?: (p: PedidoHttp) => { code: string; message: string } | null;
  /** O que a pessoa enxerga quando a function pergunta com o login dela (a política `carteira`). */
  carteira?: (tabela: string, linha: Linha) => boolean;
  /** Qualquer outro endereço que a function chame. */
  rede?: (url: string, pedido: Request) => Response | Promise<Response>;
}

export const HOST_DO_BANCO = "testedoflowcrm000000.supabase.co";
const ENDERECO = `https://${HOST_DO_BANCO}`;
const CHAVE_PUBLICA = "anon-de-teste";
const CORTE = 1000;
type Servir = (req: Request) => Response | Promise<Response>;
const deno = () => (globalThis as unknown as {
  Deno: { serve: unknown; env: { set: (nome: string, valor: string) => void } };
}).Deno;

const json = (corpo: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", ...headers } });

/** O valor da coluna, com o caminho de JSON (`dados->>chave`). */
function valorDe(linha: Linha, coluna: string): unknown {
  return coluna.split(/->>?/).reduce<unknown>((v, parte) => (v as Linha | null | undefined)?.[parte], linha) ?? null;
}

function comparar(a: unknown, b: string): number {
  if (typeof a === "number" || (typeof a === "string" && a.trim() !== "" && !isNaN(Number(a)) && !isNaN(Number(b)))) return Number(a) - Number(b);
  const [da, db] = [Date.parse(String(a)), Date.parse(b)];
  if (!isNaN(da) && !isNaN(db)) return da - db;
  return String(a) < b ? -1 : String(a) > b ? 1 : 0;
}

function passa(linha: Linha, coluna: string, filtro: string): boolean {
  const [op, ...resto] = filtro.split(".");
  const alvo = resto.join(".");
  if (op === "not") return !passa(linha, coluna, alvo);
  const v = valorDe(linha, coluna);
  if (op === "is") return alvo === "null" ? v === null : String(v) === alvo;
  if (v === null) return false;
  if (op === "eq") return String(v) === alvo;
  if (op === "neq") return String(v) !== alvo;
  if (op === "in") return alvo.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(v));
  if (op === "ilike" || op === "like") {
    const re = alvo.replace(/[.+?^${}()|[\]]/g, "\\$&").replace(/[*%]/g, ".*").replace(/\\\\(.)/g, "\\$1");
    return new RegExp(`^${re}$`, "is").test(String(v));
  }
  const c = comparar(v, alvo);
  if (op === "gt") return c > 0;
  if (op === "gte") return c >= 0;
  if (op === "lt") return c < 0;
  if (op === "lte") return c <= 0;
  throw new Error(`filtro sem suporte no teste: ${coluna}=${filtro}`);
}

/** O caminho de JSON pedido com outro nome (`negocio:payload->data->deal->>id`). A linha do teste pode já trazê-lo pronto. */
function comApelidos(linhas: Linha[], select: string): Linha[] {
  const apelidos = [...select.matchAll(/(?:^|,)\s*(\w+):(\w+(?:->>?\w+)+)/g)];
  return apelidos.length === 0 ? linhas : linhas.map((l) => ({ ...l, ...Object.fromEntries(apelidos.map(([, nome, caminho]) => [nome, l[nome] ?? valorDe(l, caminho)])) }));
}

/** O que não é filtro. O `or` só é registrado: o teste confere o texto dele nos pedidos. */
const NAO_FILTRAM = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "or"]);

export class BancoHttp {
  pedidos: PedidoHttp[] = [];
  /** As chamadas para fora do banco (a rede de mentira). */
  foraDoBanco: Request[] = [];
  private seq = 0;
  constructor(public tabelas: Record<string, Linha[]> = {}, private opcoes: Opcoes = {}) {}

  /** O que foi gravado numa tabela, na ordem. */
  gravados(tabela: string, metodo = "POST"): Linha[] {
    return this.pedidos.filter((p) => p.tabela === tabela && p.metodo === metodo).flatMap((p) => [p.corpo].flat() as Linha[]);
  }

  async responder(pedido: Request): Promise<Response> {
    const url = new URL(pedido.url);
    if (!pedido.url.startsWith(`${ENDERECO}/rest/v1/`)) {
      this.foraDoBanco.push(pedido.clone());
      if (this.opcoes.rede) return await this.opcoes.rede(pedido.url, pedido);
      throw new Error(`a function chamou ${pedido.url}, e o teste não disse o que responder`);
    }
    // A pergunta que toda function faz ao começar (_shared/distribuicao.ts): aqui o CRM já tem dono.
    if (url.pathname === "/rest/v1/rpc/modo_distribuicao") return json({ modo: "normal" });
    const texto = await pedido.text();
    const p: PedidoHttp = {
      metodo: pedido.method, tabela: url.pathname.slice("/rest/v1/".length), params: url.searchParams, corpo: texto ? JSON.parse(texto) : null,
    };
    this.pedidos.push(p);
    const falha = this.opcoes.falhar?.(p);
    if (falha) return json({ ...falha, details: null, hint: null }, falha.code === "23505" ? 409 : 400);
    if (p.tabela.startsWith("rpc/")) {
      const rpc = this.opcoes.rpcs?.[p.tabela.slice(4)];
      return rpc ? json(rpc((p.corpo ?? {}) as Linha) ?? null) : json({ code: "PGRST202", message: `Could not find the function ${p.tabela}` }, 404);
    }
    const prefer = pedido.headers.get("Prefer") ?? "";
    const tudo = this.executar(p, prefer);
    if (tudo instanceof Response) return tudo;
    const comoPessoa = pedido.headers.get("apikey") === CHAVE_PUBLICA && this.opcoes.carteira;
    const r = comoPessoa ? tudo.filter((l) => this.opcoes.carteira!(p.tabela, l)) : tudo;
    if (pedido.method === "HEAD" || prefer.includes("count=")) {
      return json(pedido.method === "HEAD" ? null : r, 200, { "Content-Range": `0-${Math.max(0, r.length - 1)}/${r.length}` });
    }
    if (pedido.method !== "GET" && !prefer.includes("return=representation")) return json(null, 204);
    if ((pedido.headers.get("Accept") ?? "").includes("vnd.pgrst.object")) {
      return r.length === 1 ? json(r[0]) : json({
        code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${r.length} rows`,
      }, 406);
    }
    return json(r);
  }

  private executar(p: PedidoHttp, prefer: string): Linha[] | Response {
    const tabela = (this.tabelas[p.tabela] ??= []);
    if (p.metodo === "POST") return this.inserir(p, tabela, prefer);
    const filtros = [...p.params].filter(([c]) => !NAO_FILTRAM.has(c));
    const achadas = tabela.filter((l) => filtros.every(([c, f]) => passa(l, c, f)));
    if (p.metodo === "PATCH") {
      for (const l of achadas) Object.assign(l, p.corpo);
      return achadas;
    }
    if (p.metodo === "DELETE") {
      this.tabelas[p.tabela] = tabela.filter((l) => !achadas.includes(l));
      return achadas;
    }
    for (const parte of (p.params.get("order") ?? "").split(",").filter(Boolean).reverse()) {
      const [coluna, sentido] = parte.split(".");
      achadas.sort((a, b) => comparar(valorDe(a, coluna) ?? "", String(valorDe(b, coluna) ?? "")) * (sentido === "desc" ? -1 : 1));
    }
    const de = Number(p.params.get("offset") ?? 0);
    return comApelidos(achadas.slice(de, de + Math.min(CORTE, Number(p.params.get("limit") ?? CORTE))), p.params.get("select") ?? "");
  }

  private inserir(p: PedidoHttp, tabela: Linha[], prefer: string): Linha[] | Response {
    const novas: Linha[] = [];
    for (const dados of [p.corpo].flat() as Linha[]) {
      const conflito = p.params.get("on_conflict")?.split(",");
      const chaves = [...(conflito ? [conflito] : []), ...(this.opcoes.unicas?.[p.tabela] ?? [])];
      const repetida = tabela.find((l) => chaves.some((c) => c.every((k) => dados[k] != null && String(l[k]) === String(dados[k]))));
      if (repetida && prefer.includes("resolution=ignore-duplicates")) continue;
      if (repetida && prefer.includes("resolution=merge-duplicates")) {
        novas.push(Object.assign(repetida, dados));
        continue;
      }
      if (repetida) return json({ code: "23505", message: "duplicate key value violates unique constraint", details: null }, 409);
      const nova = { id: `${p.tabela}-${++this.seq}`, ...dados };
      tabela.push(nova);
      novas.push(nova);
    }
    return novas;
  }
}

let atual = new BancoHttp();
/** O banco (e a rede) que as functions carregadas passam a usar. */
export function usarBanco(tabelas: Record<string, Linha[]> = {}, opcoes: Opcoes = {}): BancoHttp {
  atual = new BancoHttp(tabelas, opcoes);
  return atual;
}

/**
 * Carrega a function e devolve como chamá-la. O que ela manda para segundo plano
 * (`EdgeRuntime.waitUntil`) termina antes de a resposta chegar ao teste.
 */
export async function carregarFunction(importar: () => Promise<unknown>, env: Record<string, string> = {}) {
  const ambiente = { SUPABASE_URL: ENDERECO, SUPABASE_SERVICE_ROLE_KEY: "chave-de-teste", SUPABASE_ANON_KEY: CHAVE_PUBLICA, ...env };
  for (const [nome, valor] of Object.entries(ambiente)) deno().env.set(nome, valor);
  globalThis.fetch = (alvo: RequestInfo | URL, init?: RequestInit) => atual.responder(new Request(alvo, init));
  const pendentes: Promise<unknown>[] = [];
  Object.assign(globalThis, { EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void pendentes.push(p) } });
  let servir: Servir | null = null;
  Object.defineProperty(deno(), "serve", { configurable: true, writable: true, value: (f: Servir) => { servir = f; return {}; } });
  await importar();
  if (!servir) throw new Error("a function não chamou Deno.serve");
  return async (corpo: unknown, headers: Record<string, string> = {}, caminho = "/", metodo = "POST") => {
    const resposta = await servir!(new Request(`https://function.de.teste${caminho}`, {
      method: metodo, headers: { "Content-Type": "application/json", ...headers },
      body: metodo === "GET" ? undefined : typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    }));
    while (pendentes.length > 0) await pendentes.shift();
    const texto = await resposta.text();
    let lido: unknown = texto;
    try { lido = JSON.parse(texto); } catch { /* resposta que não é JSON fica como texto */ }
    return { status: resposta.status, corpo: lido as Linha, headers: resposta.headers };
  };
}
