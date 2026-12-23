// deno test supabase/functions/api/rotas_test.ts
// SEG-7 / INT-13 e SEG-10: a API pública só liga e mostra registros da empresa
// da chave, e o texto de fora não vira curinga nem quebra o filtro.
import assert from "node:assert/strict";
import { executarRota, ErroApi, type Chave } from "./rotas.ts";
import { telefonesIguais } from "../_shared/telefone.ts";

type Linha = Record<string, unknown>;
type Filtro = { op: string; col: string; val: unknown };
type Consulta = {
  tabela: string; acao: "select" | "insert" | "update"; filtros: Filtro[]; payload?: unknown; colunas?: string;
  ordem: [string, boolean][]; limite?: number;
};

/** O ilike de verdade: `*` vira `%` no PostgREST; `%`, `_` e o escape `\`. */
function casaIlike(padrao: string, valor: string): boolean {
  const p = padrao.replace(/\*/g, "%");
  const lit = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let re = "";
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "\\" && i + 1 < p.length) re += lit(p[++i]);
    else if (c === "%") re += ".*";
    else if (c === "_") re += ".";
    else re += lit(c);
  }
  return new RegExp(`^${re}$`, "is").test(valor);
}

/** Banco de mentira: filtra por eq, is e ilike e registra cada consulta. */
class Banco {
  consultas: Consulta[] = [];
  private seq = 0;
  constructor(public tabelas: Record<string, Linha[]>) {}

  private casa(l: Linha, f: Filtro): boolean {
    const [coluna, dentro] = f.col.split("->>");
    if (f.op === "eq") return (dentro ? (l[coluna] as Linha | undefined)?.[dentro] : l[coluna]) === f.val;
    if (f.op === "gte") return String(l[f.col]) >= String(f.val);
    if (f.op === "is") return f.val === null ? l[f.col] == null : l[f.col] === f.val;
    if (f.op === "ilike") return typeof l[f.col] === "string" && casaIlike(String(f.val), l[f.col] as string);
    if (f.op === "in") return (f.val as unknown[]).includes(l[f.col]);
    // Do `or`, só o da página seguinte (_shared/cursor.ts) filtra. Dos outros, o teste confere o texto.
    if (f.op === "or") {
      const [, col, op, quando, id] = /^(\w+)\.(gt|lt)\."([^"]+)",and\(\1\.eq\."\3",id\.\2\."([^"]+)"\)$/.exec(String(f.val)) ?? [];
      if (!col) return true;
      const passou = (a: string, b: string) => (op === "gt" ? a > b : a < b);
      return passou(String(l[col]), quando) || (l[col] === quando && passou(String(l.id), id));
    }
    throw new Error(`filtro sem suporte: ${f.op}`);
  }

  executar(c: Consulta, unico: boolean) {
    const tabela = (this.tabelas[c.tabela] ??= []);
    if (c.acao === "insert") {
      const nova = { id: `${c.tabela}-${++this.seq}`, ...(c.payload as Linha) };
      tabela.push(nova);
      return { data: { id: nova.id }, error: null };
    }
    const achadas = tabela.filter((l) => c.filtros.every((f) => this.casa(l, f)));
    if (c.acao === "update") {
      for (const l of achadas) Object.assign(l, c.payload);
      return { data: null, error: null };
    }
    for (const [col, crescente] of [...c.ordem].reverse()) {
      achadas.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (crescente ? 1 : -1));
    }
    return { data: unico ? (achadas[0] ?? null) : achadas.slice(0, c.limite), error: null };
  }

  from(tabela: string) {
    const c: Consulta = { tabela, acao: "select", filtros: [], ordem: [] };
    this.consultas.push(c);
    let unico = false;
    const add = (op: string) => (col: string, val: unknown) => { c.filtros.push({ op, col, val }); return q; };
    // deno-lint-ignore no-explicit-any
    const q: any = { // eslint-disable-line @typescript-eslint/no-explicit-any
      select: (colunas?: string) => { c.colunas ??= colunas; return q; },
      insert: (p: unknown) => { c.acao = "insert"; c.payload = p; return q; },
      update: (p: unknown) => { c.acao = "update"; c.payload = p; return q; },
      eq: add("eq"), is: add("is"), ilike: add("ilike"), in: add("in"), gte: add("gte"),
      or: (val: string) => { c.filtros.push({ op: "or", col: "", val }); return q; },
      order: (col: string, { ascending = true } = {}) => { c.ordem.push([col, ascending]); return q; },
      limit: (n: number) => { c.limite = n; return q; },
      maybeSingle: () => { unico = true; return q; },
      single: () => { unico = true; return q; },
      then: (ok: (v: unknown) => unknown, falha: (e: unknown) => unknown) =>
        Promise.resolve().then(() => this.executar(c, unico)).then(ok, falha),
    };
    return q;
  }
}

/** As duas buscas do banco pelo telefone, com a mesma regra (telefone_chave). */
function comTelefone(banco: Banco) {
  return Object.assign(banco, {
    rpc: (nome: string, p: { p_org: string; p_telefone?: string; p_telefones?: string[] }) => {
      const telefones = p.p_telefones ?? [p.p_telefone];
      const achados = banco.tabelas.contacts.filter((c) =>
        c.org_id === p.p_org && telefones.some((t) => [c.whatsapp_phone, c.phone].some((x) => telefonesIguais(t, x as string))));
      const resposta = { data: nome === "achar_contato_pelo_telefone" ? achados[0] ?? null : achados, error: null };
      const q = { select: () => q, limit: () => q, maybeSingle: () => Promise.resolve(resposta), then: (ok: (v: unknown) => unknown) => Promise.resolve(resposta).then(ok) };
      return q;
    },
  });
}

const ORG_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const ORG_B = "bbbbbbbb-0000-4000-8000-00000000000b";
const CONTATO_A = "11111111-1111-4111-8111-111111111111";
const CONTATO_B = "22222222-2222-4222-8222-222222222222";
const EMPRESA_A = "33333333-3333-4333-8333-333333333333";
const EMPRESA_B = "44444444-4444-4444-8444-444444444444";
const NEGOCIO_A = "55555555-5555-4555-8555-555555555555";
const NEGOCIO_B = "66666666-6666-4666-8666-666666666666";

const CHAVE: Chave = {
  id: "k1", orgId: ORG_A, nome: "teste",
  escopos: ["contacts:read", "contacts:write", "deals:read", "deals:write", "activities:write", "products:read"],
};

function novoBanco() {
  return new Banco({
    organizations: [{ id: ORG_A, business_model: "b2c" }],
    contacts: [
      { id: CONTATO_A, org_id: ORG_A, email: "anaxb@a.com", company_id: EMPRESA_A, merged_into_id: null },
      { id: CONTATO_B, org_id: ORG_B, email: "bia@b.com", company_id: EMPRESA_B, merged_into_id: null },
    ],
    companies: [
      { id: EMPRESA_A, org_id: ORG_A, name: "Empresa A" },
      { id: EMPRESA_B, org_id: ORG_B, name: "Empresa B" },
    ],
    deals: [
      { id: NEGOCIO_A, org_id: ORG_A, contact_id: CONTATO_A, title: "Da A", stage_id: null, status: "open" },
      // O furo antigo: um negócio da B ligado ao contato da A.
      { id: NEGOCIO_B, org_id: ORG_B, contact_id: CONTATO_A, title: "Da B", stage_id: null, status: "open" },
    ],
    activities: [],
    contact_tags: [],
    pipelines: [],
    pipeline_stages: [],
    profiles: [],
  });
}

const rota = (banco: Banco, metodo: string, caminho: string, corpo: Linha = {}, params = "") =>
  executarRota(banco as unknown as Parameters<typeof executarRota>[0], CHAVE, metodo, caminho, new URLSearchParams(params), corpo);

async function recusa(p: Promise<unknown>, status: number): Promise<ErroApi> {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof ErroApi, String(e));
    assert.equal(e.status, status);
    return e;
  }
  throw new Error("devia recusar");
}

const insercoes = (banco: Banco, tabela: string) => banco.consultas.filter((c) => c.tabela === tabela && c.acao === "insert");

Deno.test("POST /deals com contact_id de outra empresa: 422, nada gravado", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "POST", "/deals", { contact_id: CONTATO_B, title: "x" }), 422);
  assert.equal(insercoes(banco, "deals").length, 0);
});

Deno.test("POST /deals com company_id de outra empresa: 422, nada gravado", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "POST", "/deals", { contact_id: CONTATO_A, company_id: EMPRESA_B }), 422);
  assert.equal(insercoes(banco, "deals").length, 0);
});

Deno.test("POST /deals com ids da própria empresa: grava, e a empresa do contato vem filtrada pela empresa da chave", async () => {
  const banco = novoBanco();
  const r = await rota(banco, "POST", "/deals", { contact_id: CONTATO_A, title: "Novo" });
  assert.equal(r.status, 201);
  const [ins] = insercoes(banco, "deals");
  assert.equal((ins.payload as Linha).contact_id, CONTATO_A);
  assert.equal((ins.payload as Linha).company_id, EMPRESA_A);
  const leitura = banco.consultas.find((c) => c.tabela === "contacts" && c.colunas === "company_id");
  assert.ok(leitura?.filtros.some((f) => f.col === "org_id" && f.val === ORG_A), "a leitura do company_id do contato filtra a empresa");
});

Deno.test("PATCH /deals/:id com company_id de outra empresa: 422, nada muda", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { company_id: EMPRESA_B }), 422);
  assert.equal(banco.consultas.filter((c) => c.acao === "update").length, 0);
});

Deno.test("PATCH /deals/:id reabrindo um negócio perdido: volta à chance da etapa e perde o motivo", async () => {
  const banco = novoBanco();
  banco.tabelas.pipeline_stages.push({ id: "e1", org_id: ORG_A, pipeline_id: "p1", name: "Proposta", win_probability: 40 });
  Object.assign(banco.tabelas.deals[0], { status: "lost", probability: 0, stage_id: "e1", loss_reason_id: "m1" });
  await rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { status: "open" });
  const { status, probability, loss_reason_id } = banco.tabelas.deals[0];
  assert.deepEqual({ status, probability, loss_reason_id }, { status: "open", probability: 40, loss_reason_id: null });
});

Deno.test("PATCH /deals/:id com status open num negócio já em aberto não mexe na chance", async () => {
  const banco = novoBanco();
  banco.tabelas.pipeline_stages.push({ id: "e1", org_id: ORG_A, pipeline_id: "p1", name: "Proposta", win_probability: 40 });
  Object.assign(banco.tabelas.deals[0], { probability: 65, stage_id: "e1" });
  await rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { status: "open" });
  assert.equal(banco.tabelas.deals[0].probability, 65);
});

Deno.test("POST /contacts com company_id de outra empresa: 422, nada gravado", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "POST", "/contacts", { email: "novo@a.com", company_id: EMPRESA_B }), 422);
  assert.equal(insercoes(banco, "contacts").length, 0);
});

Deno.test("POST /activities com contact_id ou deal_id de outra empresa: 422, nada gravado", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "POST", "/activities", { title: "Ligar", contact_id: CONTATO_B }), 422);
  await recusa(rota(banco, "POST", "/activities", { title: "Ligar", deal_id: NEGOCIO_B }), 422);
  await recusa(rota(banco, "POST", "/activities", { title: "Ligar", deal_id: "nao-e-uuid" }), 422);
  assert.equal(insercoes(banco, "activities").length, 0);
  const ok = await rota(banco, "POST", "/activities", { title: "Ligar", deal_id: NEGOCIO_A });
  assert.equal(ok.status, 201);
});

Deno.test("GET /contacts/:id lista só os negócios da empresa da chave", async () => {
  const banco = novoBanco();
  const r = await rota(banco, "GET", `/contacts/${CONTATO_A}`);
  const deals = (r.body as { deals: Linha[] }).deals;
  assert.deepEqual(deals.map((d) => d.id), [NEGOCIO_A]);
});

Deno.test("POST /contacts com e-mail ana_b@a.com não atualiza o contato anaxb@a.com", async () => {
  const banco = novoBanco();
  const r = await rota(banco, "POST", "/contacts", { email: "ana_b@a.com", name: "Ana B" });
  assert.equal(r.status, 201);
  assert.equal((r.body as { created: boolean }).created, true);
  assert.equal(banco.consultas.filter((c) => c.acao === "update").length, 0);
});

Deno.test("GET /contacts?q= com vírgula e parênteses não abre filtro novo no or", async () => {
  const banco = novoBanco();
  await rota(banco, "GET", "/contacts", {}, "q=Silva, Ana (x)*");
  const or = banco.consultas.flatMap((c) => c.filtros).find((f) => f.op === "or");
  assert.equal(or?.val, "first_name.ilike.%Silva Ana x%,last_name.ilike.%Silva Ana x%,email.ilike.%Silva Ana x%");
});

Deno.test("company_id de outra empresa: a frase diz 'Empresa não encontrada'", async () => {
  const banco = novoBanco();
  const e = await recusa(rota(banco, "POST", "/contacts", { email: "novo@a.com", company_id: EMPRESA_B }), 422);
  assert.equal(e.message, `Empresa não encontrada: ${EMPRESA_B}`);
});

Deno.test("GET /contacts?email= com * não lista o contato parecido", async () => {
  const banco = novoBanco();
  const r = await rota(banco, "GET", "/contacts", {}, "email=ana*b@a.com");
  assert.deepEqual((r.body as { contacts: Linha[] }).contacts, []);
  const igual = await rota(banco, "GET", "/contacts", {}, "email=AnaXB@a.com");
  assert.deepEqual((igual.body as { contacts: Linha[] }).contacts.map((c) => c.id), [CONTATO_A]);
});

// AOV-1 e VEN-21: o valor da API tem a leitura do app inteiro (_shared/valor.ts).
Deno.test("POST /deals: \"1.500\" é mil e quinhentos, no negócio e nos produtos", async () => {
  const banco = novoBanco();
  banco.tabelas.products = [{ id: "p1", org_id: ORG_A, price: 10 }];
  await rota(banco, "POST", "/deals", {
    contact_id: CONTATO_A, value: "1.500",
    products: [{ product_id: "p1", quantity: "1.500", unit_price: "R$ 1.500,50" }, { product_id: "p1" }],
  });
  assert.equal((insercoes(banco, "deals")[0].payload as Linha).value, 1500);
  assert.deepEqual(insercoes(banco, "deal_products").map((c) => [(c.payload as Linha).quantity, (c.payload as Linha).unit_price]), [[1500, 1500.5], [1, 10]]);
});

Deno.test("PATCH /deals/:id: a previsão aceita data brasileira, e a que não existe é 422 sem gravar", async () => {
  const banco = novoBanco();
  await recusa(rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { close_date: "31/02/2026" }), 422);
  assert.equal(banco.consultas.some((c) => c.acao === "update"), false);
  await rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { close_date: "31/12/2026" });
  assert.equal(banco.tabelas.deals.find((d) => d.id === NEGOCIO_A)!.close_date, "2026-12-31");
});

Deno.test("POST e PATCH /deals: valor que não dá para entender é 422, e nada é gravado", async () => {
  const banco = novoBanco();
  const e = await recusa(rota(banco, "POST", "/deals", { contact_id: CONTATO_A, value: "a combinar" }), 422);
  assert.equal(e.message, 'Não entendi o valor "a combinar". Escreva só o número, como 1.500,50.');
  await recusa(rota(banco, "POST", "/deals", { contact_id: CONTATO_A, products: [{ product_id: "p1", quantity: "duas" }] }), 422);
  await recusa(rota(banco, "PATCH", `/deals/${NEGOCIO_A}`, { value: "1,500" }), 422);
  assert.equal(insercoes(banco, "deals").length, 0);
  assert.equal(banco.consultas.filter((c) => c.acao === "update").length, 0);
});

Deno.test("POST /deals: a moeda vira o código, e a que não se sabe é 422 sem gravar nada", async () => {
  const banco = novoBanco();
  await rota(banco, "POST", "/deals", { contact_id: CONTATO_A, value: 300, currency: "R$" });
  await rota(banco, "POST", "/deals", { contact_id: CONTATO_A, value: 300, currency: "usd" });
  await recusa(rota(banco, "POST", "/deals", { contact_id: CONTATO_A, value: 300, currency: "pesos" }), 422);
  assert.deepEqual(insercoes(banco, "deals").map((c) => (c.payload as Linha).currency), ["BRL", "USD"]);
});

Deno.test("POST /products: o preço usa a mesma leitura, e o que não entende é recusado", async () => {
  const banco = novoBanco();
  const chave = { ...CHAVE, escopos: [...CHAVE.escopos, "products:write"] };
  const criar = (price: unknown) => executarRota(
    banco as unknown as Parameters<typeof executarRota>[0], chave, "POST", "/products", new URLSearchParams(), { name: "Plano", price },
  );
  banco.tabelas.products = [];
  await criar("1.500,50");
  assert.equal((insercoes(banco, "products")[0].payload as Linha).price, 1500.5);
  for (const ruim of ["a combinar", "1,500", -1, ""]) {
    const e = await recusa(criar(ruim), 422);
    assert.match(e.message, /^Preço inválido para Plano/);
  }
});

Deno.test("POST /contacts: o e-mail é novo, mas o telefone já é de alguém: atualiza essa pessoa, e o número dela fica como está", async () => {
  const banco = comTelefone(novoBanco());
  Object.assign(banco.tabelas.contacts[0], { whatsapp_phone: "551187654321", email: null });
  const r = await rota(banco, "POST", "/contacts", { email: "ana@nova.com", phone: "(11) 98765-4321" });
  assert.deepEqual(r, { status: 200, body: { contact_id: CONTATO_A, created: false } });
  const { email, whatsapp_phone, phone } = banco.tabelas.contacts[0];
  assert.deepEqual({ email, whatsapp_phone, phone }, { email: "ana@nova.com", whatsapp_phone: "551187654321", phone: "(11) 98765-4321" });
});

Deno.test("POST /contacts: o telefone novo entra no formato do WhatsApp", async () => {
  const banco = comTelefone(novoBanco());
  const r = await rota(banco, "POST", "/contacts", { name: "Caio", phone: "(11) 98765-4321" });
  assert.equal(r.status, 201);
  assert.equal((insercoes(banco, "contacts")[0].payload as Linha).whatsapp_phone, "5511987654321");
});

Deno.test("GET /contacts?phone= acha em qualquer formato, só na empresa da chave, e o que não é telefone não lista todos", async () => {
  const banco = comTelefone(novoBanco());
  banco.tabelas.contacts[0].whatsapp_phone = "551187654321";
  banco.tabelas.contacts[1].whatsapp_phone = "5511987654321";
  const ids = async (telefone: string) =>
    ((await rota(banco, "GET", "/contacts", {}, `phone=${encodeURIComponent(telefone)}`)).body as { contacts: Linha[] }).contacts.map((c) => c.id);
  assert.deepEqual(await ids("(11) 98765-4321"), [CONTATO_A]);
  assert.deepEqual(await ids("123"), []);
});

Deno.test("GET /conversations?phone= procura com e sem o nono dígito", async () => {
  const banco = novoBanco();
  banco.tabelas.conversations = [
    { id: "c1", org_id: ORG_A, is_demo: false, phone_number: "551187654321" },
    { id: "c2", org_id: ORG_A, is_demo: false, phone_number: "5521987654321" },
  ];
  const r = await executarRota(
    banco as unknown as Parameters<typeof executarRota>[0], { ...CHAVE, escopos: ["conversations:read"] },
    "GET", "/conversations", new URLSearchParams("phone=11987654321"), {},
  );
  assert.deepEqual((r.body as { conversations: Linha[] }).conversations.map((c) => c.id), ["c1"]);
});

// As listas que o Gestor de Tráfego e outros sistemas leem aos poucos.
const FUNIL = { id: "f1", name: "Vendas" };
const negocioDe = (n: number, mais: Linha = {}) => ({
  id: `d${n}`, org_id: ORG_A, title: `Negócio ${n}`, stage_id: "e1", status: "open", contact_id: CONTATO_A,
  created_at: `2026-12-0${n}T12:00:00Z`, updated_at: `2026-12-1${n}T12:00:00Z`, custom_fields: {},
  stage: { id: "e1", name: "Proposta", win_probability: 40, pipeline: FUNIL }, ...mais,
});
const comNegocios = (...negocios: Linha[]) => {
  const banco = novoBanco();
  banco.tabelas.deals = negocios;
  return banco;
};
const listar = async (banco: Banco, params: string) =>
  (await rota(banco, "GET", "/deals", {}, params)).body as { deals: Linha[]; next_cursor: string | null };
const ids = (r: { deals: Linha[] }) => r.deals.map((d) => d.id);

/** Lê até acabar, como um sistema de fora faria. `noMeio` roda depois da primeira página. */
async function lerTudo(banco: Banco, params: string, noMeio = () => {}): Promise<unknown[]> {
  const lidos: unknown[] = [];
  for (let cursor: string | null = "", pagina = 1; cursor !== null && pagina < 10; pagina++) {
    const r = await listar(banco, `${params}${cursor && `&cursor=${cursor}`}`);
    lidos.push(...ids(r));
    if (pagina === 1) noMeio();
    cursor = r.next_cursor;
  }
  return lidos;
}

Deno.test("GET /deals: sem data, os mais novos primeiro, com o next_cursor só quando há outra página", async () => {
  const banco = comNegocios(negocioDe(1), negocioDe(2), negocioDe(3));
  assert.deepEqual(ids(await listar(banco, "limit=2")), ["d3", "d2"]);
  assert.deepEqual(await lerTudo(banco, "limit=2"), ["d3", "d2", "d1"]);
  // Página cheia e nada depois: não promete outra.
  assert.equal((await listar(banco, "limit=3")).next_cursor, null);
});

Deno.test("GET /deals?updated_since=: o negócio que muda no meio da leitura não faz perder outro", async () => {
  const banco = comNegocios(negocioDe(1), negocioDe(2), negocioDe(3), negocioDe(4));
  const lidos = await lerTudo(banco, "updated_since=2026-12-10&limit=2", () => { banco.tabelas.deals[0].updated_at = "2026-12-20T12:00:00Z"; });
  assert.deepEqual(lidos, ["d1", "d2", "d3", "d4", "d1"]);
});

Deno.test("GET /deals: os que mudaram no mesmo instante também passam para a página seguinte", async () => {
  const juntos = { updated_at: "2026-12-12T12:00:00.123456+00:00", created_at: "2026-12-12T12:00:00.123456+00:00" };
  const banco = comNegocios(negocioDe(2, juntos), negocioDe(3, juntos), negocioDe(1, juntos));
  assert.deepEqual(await lerTudo(banco, "updated_since=2026-12-10&limit=1"), ["d1", "d2", "d3"]);
  assert.deepEqual(await lerTudo(banco, "limit=1"), ["d3", "d2", "d1"]);
});

Deno.test("GET /deals?updated_since=: do mais antigo para o mais novo, com o próprio instante dentro", async () => {
  const banco = comNegocios(negocioDe(3), negocioDe(1), negocioDe(2));
  assert.deepEqual(ids(await listar(banco, "updated_since=2026-12-12T12:00:00Z")), ["d2", "d3"]);
  // Alterado depois de criado: vale a data da alteração, não a da criação.
  assert.deepEqual(ids(await listar(banco, "created_since=2026-12-02")), ["d2", "d3"]);
  const [, desde] = banco.consultas.filter((c) => c.tabela === "deals").map((c) => c.filtros.find((f) => f.op === "gte"));
  assert.deepEqual([desde?.col, desde?.val], ["created_at", "2026-12-02T03:00:00.000Z"]);
});

Deno.test("GET /deals: cursor e data que não dá para entender são 422, em vez de voltar ao começo", async () => {
  // O último é um cursor bem formado com um filtro dentro.
  const comFiltro = btoa('2026-12-12T12:00:00Z|d1",id.neq."x');
  for (const params of ["cursor=2", "cursor=dez", `cursor=${comFiltro}`, "updated_since=ontem", "created_since=2026-13-45"]) {
    await recusa(listar(comNegocios(), params), 422);
  }
});

Deno.test("GET /deals: cada um com a etapa e o funil, e null no que não tem etapa", async () => {
  const [semEtapa, comEtapa] = (await listar(comNegocios(negocioDe(1), negocioDe(2, { stage_id: null, stage: null })), "")).deals;
  assert.deepEqual([comEtapa.stage, comEtapa.pipeline], [{ id: "e1", name: "Proposta", win_probability: 40 }, FUNIL]);
  assert.deepEqual([semEtapa.stage, semEtapa.pipeline], [null, null]);
});

Deno.test("GET /deals/:id: a etapa segue no topo, com o pipeline_id de sempre", async () => {
  const id = "77777777-7777-4777-8777-777777777777";
  const banco = comNegocios(negocioDe(1, { id }));
  const r = (await rota(banco, "GET", `/deals/${id}`)).body as { deal: Linha; stage: Linha };
  assert.deepEqual(r.stage, { id: "e1", name: "Proposta", win_probability: 40, pipeline_id: "f1" });
  assert.deepEqual(r.deal.pipeline, FUNIL);
});

Deno.test("GET /deals e /contacts: por campanha e por anúncio", async () => {
  const campos = { utm_campaign: "Implantes", anuncio_id: "120201" };
  const banco = comNegocios(negocioDe(1, { custom_fields: campos }), negocioDe(2));
  assert.deepEqual(ids(await listar(banco, "utm_campaign=Implantes")), ["d1"]);
  assert.deepEqual(ids(await listar(banco, "ad_id=120201")), ["d1"]);
  Object.assign(banco.tabelas.contacts[0], { custom_fields: campos });
  const r = (await rota(banco, "GET", "/contacts", {}, "ad_id=120201&utm_campaign=Implantes")).body as { contacts: Linha[]; next_cursor: null };
  assert.deepEqual([r.contacts.map((c) => c.id), r.next_cursor], [[CONTATO_A], null]);
  assert.deepEqual(((await rota(banco, "GET", "/contacts", {}, "ad_id=1")).body as { contacts: Linha[] }).contacts, []);
});
