// deno test --allow-env --allow-read supabase/functions/appointment-dispatcher/index_test.ts
// Quando o lembrete da reunião sai.
import assert from "node:assert/strict";
import { carregarFunction, type Linha, usarBanco } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"));
const INTERNA = { Authorization: "Bearer chave-de-teste", apikey: "chave-de-teste" };
const H = 3_600_000;
const daquiA = (horas: number) => new Date(Date.now() + horas * H).toISOString();

/** Os textos que saíram numa rodada, para uma reunião daqui a tantas horas. */
async function lembrar({ comeca, marcadaHa, remarcadaHa, politica = [] }: { comeca: number; marcadaHa: number; remarcadaHa?: number; politica?: Linha[] }) {
  const saiu: string[] = [];
  const reuniao: Linha = {
    id: "r1", org_id: "o", title: "Apresentação", status: "scheduled", timezone: "America/Sao_Paulo", contact_id: "p",
    metadata: remarcadaHa === undefined ? {} : { remarcada_em: daquiA(-remarcadaHa) },
    created_at: daquiA(-marcadaHa), starts_at: daquiA(comeca), ends_at: daquiA(comeca + 0.5), reminder_sent_at: null, no_show_marked_at: null,
    contacts: { first_name: "Ana", last_name: null, whatsapp_phone: "5511987654321", phone: null, email: null },
  };
  usarBanco({
    appointments: [reuniao], scheduling_policies: politica, conversations: [], conversation_messages: [],
    organizations: [{ id: "o", timezone: "America/Sao_Paulo" }], contacts: [{ id: "p", org_id: "o", first_name: "Ana", whatsapp_phone: "5511987654321" }],
    channel_accounts: [{
      id: "k", org_id: "o", provider: "evolution", channel: "whatsapp", label: "V", role: "ambos", is_active: true, ai_enabled: true, is_notification_default: true,
      created_at: daquiA(-900), evolution: { server_url: "https://evo.empresa.com", api_key: "k", instance_name: "v", is_active: true },
    }],
  }, {
    rpcs: { registrar_envio_do_crm: () => null, achar_contato_pelo_telefone: () => ({ id: "p", avatar_synced_at: null }) },
    rede: async (url, pedido) => {
      if (!url.includes("evo.empresa.com")) return Response.json({});
      saiu.push((await pedido.json()).text);
      return Response.json({ key: { id: "evo-1" } });
    },
  });
  const { corpo } = await chamar({}, INTERNA);
  assert.equal(corpo.ok, true, JSON.stringify(corpo));
  assert.equal(corpo.lembretes, saiu.length);
  assert.equal(reuniao.reminder_sent_at !== null, saiu.length > 0);
  return saiu;
}

Deno.test("marcada com antecedência: lembra um dia antes, com o nome e o título", async () => {
  const [texto] = await lembrar({ comeca: 23.9, marcadaHa: 72 });
  assert.match(texto, /Ana/);
  assert.match(texto, /Apresentação/);
  assert.deepEqual(await lembrar({ comeca: 25, marcadaHa: 72 }), []);
});

Deno.test("marcada agora para amanhã: não manda 'passando para lembrar' no minuto seguinte, e sim duas horas antes", async () => {
  assert.deepEqual(await lembrar({ comeca: 20, marcadaHa: 0.01 }), []);
  assert.deepEqual(await lembrar({ comeca: 2.5, marcadaHa: 17.5 }), []);
  assert.equal((await lembrar({ comeca: 1.9, marcadaHa: 18.1 })).length, 1);
});

Deno.test("marcada para daqui a pouco: não há o que lembrar", async () => {
  assert.deepEqual(await lembrar({ comeca: 1, marcadaHa: 0.01 }), []);
  assert.deepEqual(await lembrar({ comeca: 0.2, marcadaHa: 0.8 }), []);
});

Deno.test("remarcada para amanhã: conta de quando o horário mudou, e não de quando foi criada", async () => {
  assert.deepEqual(await lembrar({ comeca: 20, marcadaHa: 200, remarcadaHa: 0.01 }), []);
  assert.equal((await lembrar({ comeca: 1.9, marcadaHa: 200, remarcadaHa: 18.1 })).length, 1);
});

Deno.test("a empresa que escolheu lembrar meia hora antes continua com meia hora", async () => {
  const politica = [{ org_id: "o", reminder_minutes_before: 30 }];
  assert.deepEqual(await lembrar({ comeca: 1.5, marcadaHa: 48, politica }), []);
  assert.equal((await lembrar({ comeca: 0.45, marcadaHa: 1, politica })).length, 1);
});
