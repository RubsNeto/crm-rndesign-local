// Os dados do CRM para o My Dashboard montar painéis (protocolo subido-feed v1). Só leitura.
//
//   GET /functions/v1/subido-feed                                → o que há para ler
//   GET /functions/v1/subido-feed?dataset=<id>&cursor=&limit=500 → { rows, next_cursor, has_more }
//
// Aberta sem login e protegida pela chave que o administrador gera em Configurações > Integrações: o
// banco guarda só o resumo dela, e é ela que diz de qual empresa são os dados. O protocolo está em
// feed-core.ts, igual em todas as soluções; o que sai daqui está em conjuntos.ts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { servir } from "../_shared/distribuicao.ts";
import { depoisDaResposta } from "../_shared/segundoPlano.ts";
import { APOIOS, APOIOS_QUE_FALTAM, CONJUNTOS, type Conjunto, SOLUCAO } from "./conjuntos.ts";
import { type Access, cursorFilter, type FeedStore, handle, idsIn, type Row } from "./feed-core.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/** O que mudou agora há pouco espera a próxima leitura: uma gravação ainda no meio apareceria depois, com hora anterior, e ficaria para trás. */
const ASSENTAR_MS = 10_000;

/** `abertura`: a primeira pergunta de cada leitura. É ela que marca a última vez que o painel leu. */
const leitor = (abertura: boolean): FeedStore => ({
  multiTenant: true,

  async verify(resumo): Promise<Access> {
    if (resumo) {
      const { data, error } = await admin.from("subido_feed_settings").select("org_id").eq("api_key_hash", resumo).maybeSingle();
      if (error) return { state: "error", detail: error };
      if (data) {
        if (abertura) {
          await depoisDaResposta(Promise.resolve(
            admin.from("subido_feed_settings").update({ last_read_at: new Date().toISOString() }).eq("org_id", data.org_id).then(({ error: e }) => {
              if (e) console.error("[subido-feed] leitura não marcada", e.code);
            }),
          ));
        }
        return { state: "ok", org: data.org_id };
      }
    }
    const { count, error } = await admin.from("subido_feed_settings").select("org_id", { count: "exact", head: true });
    if (error) return { state: "error", detail: error };
    return { state: count ? "invalid" : "off" };
  },

  async page(def, { after, limit, org }) {
    let consulta = admin.from(def.table).select(def.select)
      .eq(def.tenantColumn!, org)
      .not(def.cursor, "is", null)
      .lt(def.cursor, new Date(Date.now() - ASSENTAR_MS).toISOString());
    if ((def as Conjunto).comExemplos) consulta = consulta.not("is_demo", "is", true);
    if (after) consulta = consulta.or(cursorFilter(def.cursor, after));
    const { data, error } = await consulta.order(def.cursor).order("id").limit(limit);
    return error ? { error } : { rows: (data ?? []) as unknown as Row[] };
  },

  async lookups(def, _org, rows) {
    const buscas = Object.entries(def.lookups ?? {}).map(async ([chave, campos]) => {
      const { tabela, colunas, nome } = APOIOS[chave];
      const nomes = new Map<string, string>();
      const ids = idsIn(rows, campos);
      // De 100 em 100: os ids vão no endereço da consulta.
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await admin.from(tabela).select(colunas).in("id", ids.slice(i, i + 100));
        if (error) throw new Error(`${chave}: ${error.message}`);
        for (const linha of (data ?? []) as unknown as Row[]) {
          const valor = nome(linha);
          if (valor) nomes.set(String(linha.id), String(valor));
        }
      }
      return [chave, nomes] as const;
    });
    return Object.fromEntries(await Promise.all(buscas));
  },
});

servir((req) =>
  handle(req, {
    solution: SOLUCAO,
    datasets: CONJUNTOS,
    store: leitor(!new URL(req.url).searchParams.get("dataset")),
    problems: APOIOS_QUE_FALTAM,
  })
);
