// deno test --allow-env --allow-read supabase/functions/subido-feed/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, type Linha, usarBanco } from "../../../src/test/functionDeTeste.ts";
import { CONJUNTOS, SOLUCAO } from "./conjuntos.ts";
import { checkConfig, sha256 } from "./feed-core.ts";

const servir = await carregarFunction(() => import("./index.ts"));
const CHAVE = "feed_chave-da-empresa-a";
const ANTES = "2026-12-01T12:00:00+00:00";
const ler = (busca = "", chave: string | null = CHAVE) => servir(null, chave ? { Authorization: `Bearer ${chave}` } : {}, `/subido-feed${busca}`, "GET");

const negocio = (id: string, mais: Linha = {}): Linha => ({
  id, org_id: "a", title: "Reforma", value: "1500.50", currency: "BRL", status: "open", probability: 40, ai_close_probability: null, stage_id: "e1",
  loss_reason_id: null, owner_id: "u1", company_id: null, close_date: null, closed_at: null, created_at: ANTES, updated_at: ANTES, is_demo: false,
  contato: null, campanha: null, anuncio: null, ...mais,
});
async function banco(tabelas: Record<string, Linha[]> = {}) {
  return usarBanco({
    subido_feed_settings: [
      { org_id: "a", api_key_hash: await sha256(CHAVE), last_read_at: null },
      { org_id: "b", api_key_hash: await sha256("feed_chave-da-empresa-b"), last_read_at: null },
    ],
    profiles: [{ id: "u1", full_name: "Marina Prado" }, { id: "u2", full_name: "" }],
    pipeline_stages: [{ id: "e1", name: "Proposta", funil: { name: "Vendas" } }],
    ...tabelas,
  });
}

Deno.test("os conjuntos seguem o contrato do My Dashboard: cursor, empresa em toda leitura e nenhuma coluna proibida", () => {
  assert.deepEqual(checkConfig(SOLUCAO, CONJUNTOS, true), []);
  for (const c of CONJUNTOS) {
    // O que a pessoa escreve ou recebe fica de fora também do que é lido.
    assert.deepEqual(c.select.match(/\b(phone\w*|email|body|comment|transcript|summary|last_message_preview|notes?|recording_path|address)\b/g), null, c.id);
  }
});

Deno.test("sem chave gerada o acesso está desligado; com a chave errada ou sem ela, 401", async () => {
  usarBanco({ subido_feed_settings: [] });
  const desligado = await ler();
  assert.deepEqual(desligado.status, 403);
  assert.match(String(desligado.corpo.error), /Gere o código em Configurações/);
  const b = await banco({ deals: [negocio("d1")] });
  for (const chave of ["feed_errada", null]) assert.deepEqual((await ler("?dataset=negocios", chave)).status, 401);
  assert.deepEqual(b.pedidos.filter((p) => p.tabela === "deals"), []);
});

Deno.test("não conseguir conferir a chave não é chave errada", async () => {
  usarBanco({}, { falhar: (p) => (p.tabela === "subido_feed_settings" ? { code: "57014", message: "canceling statement" } : null) });
  const r = await ler();
  assert.deepEqual(r.status, 500);
  assert.deepEqual(r.corpo.error, "Não foi possível conferir a chave agora.");
});

Deno.test("a chave diz a empresa: só os dados dela saem, sem os de exemplo e sem o que ainda está sendo gravado", async () => {
  const b = await banco({
    deals: [
      negocio("d1"), negocio("d2", { org_id: "b" }), negocio("d3", { is_demo: true }), negocio("d4", { updated_at: new Date().toISOString() }),
    ],
  });
  const r = await ler("?dataset=negocios");
  assert.deepEqual((r.corpo.rows as Linha[]).map((l) => l.id), ["d1"]);
  assert.deepEqual(r.corpo.has_more, false);
  assert.deepEqual(b.pedidos.find((p) => p.tabela === "deals")!.params.get("org_id"), "eq.a");
});

Deno.test("o negócio sai com as palavras da tela, a campanha do cliente e a previsão no dia certo", async () => {
  await banco({
    deals: [negocio("d1", {
      title: "Atendimento 11 98765-4321", status: "won", close_date: "2026-12-01", closed_at: ANTES, contato: { source: "meta_ads" },
      campanha: "2026-12-22 Fachadas", anuncio: "Vídeo da obra", owner_id: "u2",
    })],
  });
  const [linha] = (await ler("?dataset=negocios")).corpo.rows as Linha[];
  assert.deepEqual(linha, {
    id: "d1", titulo: "Atendimento tel. final 4321", valor: 1500.5, moeda: "BRL", funil: "Vendas", etapa: "Proposta", status: "ganho", probabilidade: 40,
    probabilidade_ia: null, motivo_perda: null, responsavel: null, empresa: null, origem: "Anúncio na Meta",
    // A data no nome não é um telefone: a campanha sai inteira, para casar com a do anúncio.
    campanha: "2026-12-22 Fachadas", anuncio: "Vídeo da obra",
    // Sem hora, o My Dashboard leria a véspera, e o dia 1º cairia no mês anterior.
    data_prevista: "2026-12-01T12:00:00-03:00", fechado_em: ANTES, criado_em: ANTES, atualizado_em: ANTES,
  });
});

Deno.test("página por página, sem repetir: a próxima começa depois da última linha", async () => {
  const b = await banco({ deals: ["d1", "d2", "d3"].map((id) => negocio(id)) });
  const primeira = await ler("?dataset=negocios&limit=2");
  assert.deepEqual((primeira.corpo.rows as Linha[]).map((l) => l.id), ["d1", "d2"]);
  assert.deepEqual([primeira.corpo.has_more, primeira.corpo.next_cursor], [true, `${ANTES}|d2`]);
  await ler(`?dataset=negocios&limit=2&cursor=${encodeURIComponent(String(primeira.corpo.next_cursor))}`);
  const ultima = b.pedidos.filter((p) => p.tabela === "deals").at(-1)!;
  assert.deepEqual(ultima.params.get("or"), `(updated_at.gt."${ANTES}",and(updated_at.eq."${ANTES}",id.gt."d2"))`);
  assert.deepEqual(ultima.params.get("order"), "updated_at.asc,id.asc");
});

Deno.test("todo conjunto manda todas as colunas que anuncia, e só elas", async () => {
  // A linha tem tudo o que o conjunto pede ao banco, e também o que ele não pode mandar.
  const lidas = (select: string) => Object.fromEntries(select.split(",").map((coluna) => [coluna.trim().split(":")[0], null]));
  await banco(Object.fromEntries(CONJUNTOS.map((c) => [c.table, [
    { ...lidas(c.select), id: "x1", org_id: "a", [c.cursor]: ANTES, is_demo: false, phone: "11987654321", email: "a@exemplo.com" },
  ]])));
  for (const c of CONJUNTOS) {
    const [linha] = (await ler(`?dataset=${c.id}`)).corpo.rows as Linha[];
    assert.deepEqual(Object.keys(linha).sort(), c.columns.map((x) => x.name).sort(), c.id);
    assert.ok(!JSON.stringify(linha).includes("98765"), c.id);
  }
});

Deno.test("a tela sabe quando o painel leu: marca na abertura da leitura, e não a cada página", async () => {
  const b = await banco({ deals: [negocio("d1")] });
  await ler("?dataset=negocios");
  assert.deepEqual(b.gravados("subido_feed_settings", "PATCH"), []);
  const manifesto = await ler();
  assert.deepEqual(manifesto.status, 200);
  assert.deepEqual(b.gravados("subido_feed_settings", "PATCH").length, 1);
  assert.deepEqual(b.tabelas.subido_feed_settings.map((l) => l.last_read_at !== null), [true, false]);
});

Deno.test("falha ao buscar um nome não manda a linha sem ele: o painel tenta de novo", async () => {
  usarBanco({ subido_feed_settings: [{ org_id: "a", api_key_hash: await sha256(CHAVE) }], deals: [negocio("d1")] }, {
    falhar: (p) => (p.tabela === "profiles" ? { code: "57014", message: "canceling statement" } : null),
  });
  const r = await ler("?dataset=negocios");
  assert.deepEqual(r.status, 500);
  assert.deepEqual(r.corpo.error, "Não foi possível ler os dados agora.");
});
