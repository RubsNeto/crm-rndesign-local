import { expect, test } from "@playwright/test";
import { ctx, esperar, Limpeza, MARCADOR, ok, telefoneUnico, uid, type Ctx } from "./ctx";

/**
 * O My Dashboard lê os números do CRM com o código gerado em Configurações › Integrações.
 *
 * Só roda em empresa sem o My Dashboard ligado: gerar um código derruba o que está em uso.
 */

test.describe.configure({ mode: "serial" });
test.skip(!process.env.HARD, "hard smoke: rode com npm run test:hard");

type Linha = Record<string, unknown>;
type Resposta = { status: number; json: { datasets?: { id: string }[]; solution?: { id: string }; rows?: Linha[]; next_cursor?: string; has_more?: boolean } };

/** Sem código que valha: 403 quando ninguém gerou um, 401 quando há outro (o banco pode ter mais de uma empresa). */
const FECHADO = [401, 403];

let c: Ctx;
let jaLigado = false;
let chave = "";
const limpeza = new Limpeza();
const sufixo = uid().slice(0, 8);
const contato = { email: `e2ehard.painel.${sufixo}@exemplo.com`, telefone: telefoneUnico() };

async function ler(parametros: Record<string, string> = {}, token = chave): Promise<Resposta> {
  const resp = await fetch(`${c.functions}/subido-feed?${new URLSearchParams(parametros)}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: resp.status, json: await resp.json().catch(() => ({})) };
}

/** Todas as páginas de um conjunto, como o painel lê. */
async function conjunto(id: string): Promise<Linha[]> {
  const linhas: Linha[] = [];
  for (let cursor: string | undefined; ;) {
    const { status, json } = await ler({ dataset: id, limit: "500", ...(cursor ? { cursor } : {}) });
    expect(status).toBe(200);
    linhas.push(...(json.rows ?? []));
    if (!json.has_more) return linhas;
    cursor = json.next_cursor;
  }
}

test.beforeAll(async () => {
  c = await ctx();
  jaLigado = !!ok(await c.db.from("subido_feed_settings").select("org_id").maybeSingle(), "ler o código do painel");
});

test.beforeEach(() => test.skip(jaLigado, "esta empresa já usa o My Dashboard"));

test.afterAll(async () => {
  await limpeza.rodar();
});

test("sem código gerado, nada sai", async () => {
  expect(FECHADO).toContain((await ler({}, "feed_inventada")).status);
});

test("o painel lê o negócio com a campanha, e o contato sem nome, telefone nem e-mail", async () => {
  limpeza.add("código do painel", async () => { ok(await c.db.rpc("desligar_chave_do_painel"), "desligar"); });
  chave = ok(await c.db.rpc("gerar_chave_do_painel"), "gerar o código") as string;

  const pessoa = ok(await c.db.from("contacts").insert({
    org_id: c.orgId, first_name: `${MARCADOR} Painel ${sufixo}`, email: contato.email, whatsapp_phone: contato.telefone,
    source: "meta_ads", custom_fields: { utm_campaign: `Campanha ${sufixo}` },
  }).select("id").single(), "criar contato");
  limpeza.add("contato", async () => { ok(await c.db.from("contacts").delete().eq("id", pessoa.id), "apagar contato"); });
  // Quem escreve o telefone no título não manda o telefone para o painel.
  const negocio = ok(await c.db.from("deals").insert({
    org_id: c.orgId, title: `Orçamento ${contato.telefone}`, contact_id: pessoa.id, value: 1500,
  }).select("id").single(), "criar negócio");
  limpeza.add("negócio", async () => { ok(await c.db.from("deals").delete().eq("id", negocio.id), "apagar negócio"); });

  const manifesto = await ler();
  expect(manifesto.status).toBe(200);
  expect(manifesto.json.solution?.id).toBe("flow-crm");
  expect(manifesto.json.datasets?.map((d) => d.id)).toEqual(expect.arrayContaining(["negocios", "contatos", "conversas"]));

  // O que mudou nos últimos segundos entra na leitura seguinte.
  const linha = await esperar("o negócio na leitura", async () => (await conjunto("negocios")).find((n) => n.id === negocio.id), { timeout: 40_000, intervalo: 3_000 });
  expect(linha).toMatchObject({ valor: 1500, status: "aberto", origem: "Anúncio na Meta", campanha: `Campanha ${sufixo}` });
  expect(String(linha.titulo)).not.toContain(contato.telefone);

  const doContato = (await conjunto("contatos")).find((x) => x.id === pessoa.id);
  expect(doContato).toMatchObject({ status: "lead", campanha: `Campanha ${sufixo}` });
  const texto = JSON.stringify(doContato);
  for (const proibido of [contato.email, contato.telefone, `Painel ${sufixo}`]) expect(texto).not.toContain(proibido);

  const depois = ok(await c.db.from("subido_feed_settings").select("last_read_at").maybeSingle(), "ler o estado");
  expect(depois?.last_read_at, "a tela mostra quando o painel leu").toBeTruthy();
});

test("código novo derruba o anterior, e desligar derruba todos", async () => {
  const antiga = chave;
  chave = ok(await c.db.rpc("gerar_chave_do_painel"), "gerar outro código") as string;
  expect((await ler({}, antiga)).status).toBe(401);
  expect((await ler()).status).toBe(200);

  ok(await c.db.rpc("desligar_chave_do_painel"), "desligar");
  expect(FECHADO).toContain((await ler()).status);
});
