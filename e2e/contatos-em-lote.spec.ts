import { test, expect, type Page } from "@playwright/test";
import { gotoPage, uniqueName } from "./helpers";
import { supabaseCtx, type SupabaseCtx } from "./utils/supabase";

/**
 * Vários contatos de uma vez: marcar, pôr uma tag, desfazer e excluir, com o banco de verdade.
 * Os contatos e a tag levam o nome único do teste e saem no fim, mesmo se ele parar no meio.
 */
const NOME = uniqueName("Lote");
const TAG = `Tag ${NOME}`;
const QUANTOS = 5;

const cabecalho = (ctx: SupabaseCtx) => ({
  apikey: ctx.apikey, Authorization: ctx.authorization, "Content-Type": "application/json", Prefer: "return=representation",
});

async function criar<T>(page: Page, ctx: SupabaseCtx, tabela: string, linhas: object | object[]): Promise<T[]> {
  const r = await page.request.post(`${ctx.base}/rest/v1/${tabela}?select=id`, { headers: cabecalho(ctx), data: linhas });
  if (!r.ok()) throw new Error(`${tabela}: ${r.status()} ${await r.text()}`);
  return (await r.json()) as T[];
}

/** Quantos dos contatos do teste têm a tag, direto do banco. */
async function comATag(page: Page, ctx: SupabaseCtx, tag: string): Promise<number> {
  const r = await page.request.get(`${ctx.base}/rest/v1/contact_tags?select=contact_id&tag_id=eq.${tag}`, { headers: cabecalho(ctx) });
  return ((await r.json()) as unknown[]).length;
}

let ctx: SupabaseCtx;
let tag = "";

test.afterEach(async ({ page }) => {
  if (!ctx) return;
  await page.request.delete(`${ctx.base}/rest/v1/contacts?first_name=like.${encodeURIComponent(`${NOME}*`)}&select=id`, { headers: cabecalho(ctx) });
  if (tag) await page.request.delete(`${ctx.base}/rest/v1/tags?id=eq.${tag}&select=id`, { headers: cabecalho(ctx) });
});

test("contatos em lote: marca, põe tag, desfaz e exclui", async ({ page }) => {
  ctx = await supabaseCtx(page);
  tag = (await criar<{ id: string }>(page, ctx, "tags", { org_id: ctx.orgId, name: TAG, color: "#0ea5e9" }))[0].id;
  await criar(page, ctx, "contacts", Array.from({ length: QUANTOS }, (_, i) => ({ org_id: ctx.orgId, first_name: `${NOME} ${i + 1}` })));

  await gotoPage(page, "/contacts", "Contatos");
  await page.getByTestId("contact-search").fill(NOME);
  const linhas = page.getByTestId("contact-row").filter({ hasText: NOME });
  await expect(linhas).toHaveCount(QUANTOS);
  const caixas = linhas.getByTestId("contact-marcar");
  const barra = page.getByTestId("contatos-barra");
  await expect(barra).toBeHidden();

  // Um, e a faixa até o terceiro com o Shift. Marcar não abre a ficha.
  await linhas.nth(0).hover();
  await caixas.nth(0).click();
  await expect(barra).toContainText("1 marcado");
  await caixas.nth(2).click({ modifiers: ["Shift"] });
  await expect(barra).toContainText("3 marcados");
  await expect(page.getByTestId("contact-ver-ficha")).toHaveCount(0);

  // A tag entra nos três e o "Desfazer" tira deles.
  await page.getByTestId("contatos-tag").click();
  await page.getByTestId("contatos-tags").getByRole("button", { name: TAG }).click();
  await expect(page.getByText(`Tag "${TAG}" em 3 contatos.`)).toBeVisible();
  await expect(linhas.filter({ hasText: TAG })).toHaveCount(3);
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(linhas.filter({ hasText: TAG })).toHaveCount(0);
  expect(await comATag(page, ctx, tag)).toBe(0);

  // "Marcar todos" e excluir: some da lista e do banco.
  await page.getByTestId("contatos-marcar-todos").click();
  await expect(barra).toContainText(`${QUANTOS} marcados`);
  await page.getByTestId("contatos-excluir").click();
  await page.getByTestId("contatos-excluir-sim").click();
  await expect(linhas).toHaveCount(0);
  await expect(barra).toBeHidden();
  const resta = await page.request.get(
    `${ctx.base}/rest/v1/contacts?select=id&first_name=like.${encodeURIComponent(`${NOME}*`)}`, { headers: cabecalho(ctx) },
  );
  expect(await resta.json()).toEqual([]);
});
