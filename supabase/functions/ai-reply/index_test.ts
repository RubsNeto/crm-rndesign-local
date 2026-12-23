// deno test --allow-env --allow-read supabase/functions/ai-reply/index_test.ts
// O que acontece com a mensagem que chega enquanto a IA responde a anterior.
import assert from "node:assert/strict";
import { carregarFunction, type Linha, usarBanco } from "../../../src/test/functionDeTeste.ts";

const chamar = await carregarFunction(() => import("./index.ts"), { LOVABLE_API_KEY: "k" });
const INTERNA = { Authorization: "Bearer chave-de-teste", apikey: "chave-de-teste" };
const segundos = (s: number) => new Date(Date.now() + s * 1000).toISOString();

const texto = (content: string) => ({ role: "assistant", content });
const usa = (name: string, args: unknown) => ({
  role: "assistant", content: null, tool_calls: [{ id: "t1", type: "function", function: { name, arguments: JSON.stringify(args) } }],
});
/** Um dia útil daqui a uma semana, dentro da política de agenda padrão. */
const DIA_LIVRE = (() => {
  const d = new Date(Date.now() + 7 * 86_400_000);
  while ([0, 6].includes(d.getUTCDay())) d.setTime(d.getTime() + 86_400_000);
  return d.toISOString().slice(0, 10);
})();
const agendar = (evidencia: string) => usa("agendar_reuniao", { data: DIA_LIVRE, hora: "10:00", evidencia });

/**
 * Uma conversa com a IA em que "Quero marcar uma reunião" está sem resposta. `antesDaIA` e
 * `antesDoEnvio` rodam quando o modelo e o WhatsApp são chamados, com o número da chamada.
 */
function cenario(respostas: unknown[], { antesDaIA, antesDoEnvio }: { antesDaIA?: (vez: number) => void; antesDoEnvio?: (vez: number) => void } = {}) {
  const mensagem = (id: string, content: string, mais: Linha = {}): Linha => ({
    id, org_id: "o", conversation_id: "c", direction: "inbound", type: "text", content, is_internal_note: false, is_from_ai: false, status: "received",
    sent_at: new Date().toISOString(), ...mais,
  });
  const primeira = mensagem("a", "Pode ser às 10h, quero marcar uma reunião", { sent_at: segundos(-9) });
  const conversa: Linha = {
    id: "c", org_id: "o", provider: "evolution", phone_number: "5511987654321", channel: "whatsapp", channel_account_id: "k", is_demo: false,
    status: "ai_active", assigned_to: null, contact_id: "p", deal_id: null, channel_contact_name: null, aguardando_desde: primeira.sent_at, ia_desde: segundos(-60),
  };
  const saiu: string[] = [];
  const pedidosAIA: string[] = [];
  let [daIA, doEnvio] = [0, 0];
  const banco = usarBanco({
    conversations: [conversa], conversation_messages: [primeira], contacts: [{ id: "p", first_name: "Ana", source: null, client_memory: null }],
    organizations: [{ id: "o", timezone: "America/Sao_Paulo" }],
    ai_messaging_config: [{ org_id: "o", is_active: true, agent_name: "Bia", agent_tone: "t", agent_objective: "o", working_hours: null, context_window_size: 20, human_trigger_rules: {}, funnel_actions: { enabled: false } }],
    scheduling_policies: [{ org_id: "o", ai_enabled: true }],
    channel_accounts: [{
      id: "k", org_id: "o", provider: "evolution", channel: "whatsapp", label: "V", role: "ambos", is_active: true, ai_enabled: true, ai_funnel_mode: "inherit", created_at: segundos(-999),
      evolution: { server_url: "https://evo.empresa.com", api_key: "k", instance_name: "v", is_active: true },
    }],
  }, {
    rpcs: { get_org_ai_keys: () => [], registrar_envio_do_crm: () => null },
    falhar: (p) => {
      if (p.metodo !== "POST" || p.tabela !== "conversation_messages") return null;
      // O gatilho marcar_quem_espera: a mensagem que sai encerra a espera que começou antes dela.
      const m = p.corpo as Linha;
      m.sent_at ??= new Date().toISOString();
      m.is_internal_note ??= false;
      if (m.direction === "outbound" && m.status !== "failed" && conversa.aguardando_desde && String(conversa.aguardando_desde) <= String(m.sent_at)) conversa.aguardando_desde = null;
      return null;
    },
    rede: async (url, pedido) => {
      if (url.includes("ai.gateway.lovable.dev")) {
        const { messages } = await pedido.json() as { messages: { content: unknown }[] };
        pedidosAIA.push(JSON.stringify(messages));
        daIA++;
        antesDaIA?.(daIA);
        return Response.json({ choices: [{ message: respostas[Math.min(daIA, respostas.length) - 1], finish_reason: "stop" }] });
      }
      if (url.includes("evo.empresa.com")) {
        doEnvio++;
        antesDoEnvio?.(doEnvio);
        saiu.push((await pedido.json()).text);
        return Response.json({ key: { id: `evo-${saiu.length}` } });
      }
      // A rodada recomeçada é outra chamada da mesma function.
      if (url.endsWith("/functions/v1/ai-reply")) return Response.json((await chamar(await pedido.json(), INTERNA)).corpo);
      return Response.json({});
    },
  });
  /** O cliente escreve: o gatilho só marca a espera quando ninguém esperava. */
  const chega = (id: string, content: string) => {
    if (banco.tabelas.conversation_messages.some((m) => m.id === id)) return;
    const nova = mensagem(id, content);
    banco.tabelas.conversation_messages.push(nova);
    conversa.aguardando_desde ??= nova.sent_at;
  };
  return { banco, conversa, saiu, pedidosAIA, chega, mensagem };
}
const responder = () => chamar({ conversation_id: "c" }, INTERNA);
const hora = (c: ReturnType<typeof cenario>, id: string) => c.banco.tabelas.conversation_messages.find((m) => m.id === id)!.sent_at;

Deno.test("chegou enquanto a resposta saía: o cliente segue esperando, e a rodada dela responde", async () => {
  const c = cenario([texto("Que dia fica bom?"), texto("Atendemos, sim.")], { antesDoEnvio: (vez) => { if (vez === 1) c.chega("b", "Aliás, vocês atendem em Santos?"); } });
  assert.equal((await responder()).corpo.replied, "Que dia fica bom?");
  assert.equal(c.conversa.aguardando_desde, hora(c, "b"));
  assert.equal((await responder()).corpo.replied, "Atendemos, sim.");
  assert.equal(c.conversa.aguardando_desde, null);
  assert.deepEqual(c.saiu, ["Que dia fica bom?", "Atendemos, sim."]);
});

Deno.test("nada chegou no meio: a espera acaba com a resposta", async () => {
  const c = cenario([texto("Que dia fica bom?")]);
  await responder();
  assert.equal(c.conversa.aguardando_desde, null);
  assert.deepEqual((await responder()).corpo, { skipped: "ninguém espera resposta" });
});

Deno.test("chegou enquanto a IA marcava a reunião: ela avisa que marcou, e a pergunta continua na fila", async () => {
  const c = cenario([agendar("Pode ser às 10h"), texto("Marcado!"), texto("Rua Sete, 10.")], { antesDaIA: (vez) => { if (vez === 2) c.chega("b", "qual o endereço?"); } });
  assert.equal((await responder()).corpo.replied, "Marcado!");
  assert.equal(c.banco.tabelas.appointments.length, 1);
  assert.equal(c.conversa.aguardando_desde, hora(c, "b"));
  assert.equal((await responder()).corpo.replied, "Rua Sete, 10.");
});

Deno.test("a agenda recusou e chegou mensagem nova: quem responde é a rodada dela, com tudo", async () => {
  const c = cenario([agendar("frase que o cliente não disse"), texto("Que dia?"), texto("Amanhã às 10h, combinado?")], { antesDaIA: (vez) => { if (vez === 2) c.chega("b", "amanhã"); } });
  assert.match(String((await responder()).corpo.skipped), /o cliente escreveu mais/);
  assert.deepEqual(c.saiu, []);
  assert.equal((await responder()).corpo.replied, "Amanhã às 10h, combinado?");
});

Deno.test("a rodada anterior respondeu enquanto esta pensava: recomeça, lendo o que ela disse", async () => {
  const c = cenario([texto("Que dia fica bom?"), texto("Marcado. Atendemos em Santos, sim.")], {
    antesDaIA: (vez) => {
      if (vez !== 1) return;
      // A resposta da outra rodada, que não tinha lido a pergunta: a espera passa a ser a da pergunta.
      c.banco.tabelas.conversation_messages.push(c.mensagem("r", "Marcado para amanhã às 10h!", { direction: "outbound", is_from_ai: true, status: "sent" }));
      c.conversa.aguardando_desde = hora(c, "b");
    },
  });
  c.chega("b", "vocês atendem em Santos?");
  assert.match(String((await responder()).corpo.skipped), /esta recomeça/);
  assert.deepEqual(c.saiu, ["Marcado. Atendemos em Santos, sim."]);
  assert.match(c.pedidosAIA[1], /Marcado para amanhã às 10h!/);
  assert.equal(c.conversa.aguardando_desde, null);
});

Deno.test("recomeça uma vez só: outra resposta de novo deixa a conversa na fila, sem gastar mais crédito", async () => {
  let n = 0;
  const c = cenario([texto("Que dia fica bom?")], {
    antesDaIA: () => { c.banco.tabelas.conversation_messages.push(c.mensagem(`r${++n}`, "Resposta de outra rodada", { direction: "outbound", is_from_ai: true, status: "sent" })); },
  });
  await responder();
  assert.equal(c.pedidosAIA.length, 2);
  assert.deepEqual(c.saiu, []);
  assert.notEqual(c.conversa.aguardando_desde, null);
});

Deno.test("nota interna escrita no meio não é resposta ao cliente", async () => {
  const c = cenario([texto("Que dia fica bom?")], {
    antesDaIA: () => { c.banco.tabelas.conversation_messages.push(c.mensagem("n", "Cliente antigo", { direction: "outbound", is_from_ai: true, is_internal_note: true, status: "sent" })); },
  });
  assert.equal((await responder()).corpo.replied, "Que dia fica bom?");
  assert.equal(c.pedidosAIA.length, 1);
});
