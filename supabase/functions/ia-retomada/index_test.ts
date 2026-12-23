// deno test --allow-env --allow-read supabase/functions/ia-retomada/index_test.ts
import assert from "node:assert/strict";
import { carregarFunction, type Linha, usarBanco } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const haMinutos = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
/** O horário da IA que abriu há tantos minutos, todos os dias. */
const abriuHa = (min: number) => {
  const hhmm = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(d);
  return { days: [1, 2, 3, 4, 5, 6, 7], start: hhmm(new Date(Date.now() - min * 60_000)), end: hhmm(new Date(Date.now() + 60 * 60_000)) };
};

/** Um cliente esperando a IA. Devolve o motivo com que ele foi para a equipe, ou null se continuou com ela. */
async function retomar({ resposta, espera, motivo = null, horario = null }: {
  resposta: () => Response; espera: number; motivo?: string | null; horario?: unknown;
}) {
  let passou: string | null = null;
  let pediu = 0;
  const esperando: Linha = { conversa: "c", org: "o", contato: "p", negocio: null, motivo, desde: haMinutos(espera) };
  usarBanco({ ai_messaging_config: [{ org_id: "o", working_hours: horario, org: { timezone: "UTC" } }] }, {
    rpcs: {
      internal_cron_secret: () => "segredo", quem_espera_a_ia: () => [esperando],
      passar_para_a_equipe: ({ p_motivo }) => { passou = String(p_motivo); return true; },
    },
    rede: () => { pediu++; return resposta(); },
  });
  const { corpo } = await chamar({}, { "x-cron-secret": "segredo" });
  assert.equal(corpo.ok, true);
  return { passou, pediu };
}
const falha = (status: number, error: string) => () => Response.json({ error }, { status });
const SEM_CREDITO = "Os créditos de IA do projeto acabaram. Recarregue para continuar usando os recursos de IA.";

Deno.test("a IA respondeu: a conversa continua com ela", async () => {
  assert.deepEqual(await retomar({ resposta: () => Response.json({ ok: true }), espera: 300 }), { passou: null, pediu: 1 });
});

Deno.test("sem crédito de IA, a equipe assume na primeira falha, com o motivo", async () => {
  assert.equal((await retomar({ resposta: falha(402, SEM_CREDITO), espera: 4 })).passou, SEM_CREDITO);
});

Deno.test("falha que pode ser passageira: insiste por meia hora e só então passa para a equipe", async () => {
  const resposta = falha(502, "A credencial de IA foi recusada pelo provedor. Verifique a configuração do projeto.");
  assert.equal((await retomar({ resposta, espera: 20 })).passou, null);
  assert.match(String((await retomar({ resposta, espera: 31 })).passou), /credencial de IA foi recusada/);
});

Deno.test("quem escreveu de madrugada conta da abertura: uma falha logo cedo não esvazia a fila da IA", async () => {
  const resposta = falha(429, "A IA está recebendo muitas requisições agora. Tente de novo em alguns segundos.");
  assert.equal((await retomar({ resposta, espera: 600, horario: abriuHa(5) })).passou, null);
  assert.match(String((await retomar({ resposta, espera: 600, horario: abriuHa(40) })).passou), /muitas requisições/);
});

Deno.test("a que a IA não pode mais responder vai direto para a equipe, sem chamar o modelo", async () => {
  assert.deepEqual(
    await retomar({ resposta: () => Response.json({ ok: true }), espera: 4, motivo: "A IA está desligada neste canal." }),
    { passou: "A IA está desligada neste canal.", pediu: 0 },
  );
});
