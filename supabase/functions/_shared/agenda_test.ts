import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { bancoFalso, type Pedido } from "../../../src/test/bancoFalso.ts";
import { POLITICA_PADRAO, evidenciaConfere, executarFerramentaAgenda, instanteNoFuso, partesNoFuso, validarPedido } from "./agenda.ts";

const FUSO = "America/Sao_Paulo";

Deno.test("instanteNoFuso converte hora local de São Paulo para UTC", () => {
  const d = instanteNoFuso("2026-10-06", "09:30", FUSO)!;
  assertEquals(d.toISOString(), "2026-10-06T12:30:00.000Z");
  const p = partesNoFuso(d, FUSO);
  assertEquals([p.hora, p.minuto, p.diaSemana], [9, 30, 2]);
  assertEquals(instanteNoFuso("2026-13-01", "09:00", FUSO), null);
  assertEquals(instanteNoFuso("2026-02-30", "09:00", FUSO), null);
});

Deno.test("validarPedido aplica antecedência, dias, expediente e duração", () => {
  const agora = new Date("2026-10-05T12:00:00.000Z"); // segunda 09:00 em SP
  const ok = validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "10:00", null, agora);
  assertEquals(ok.ok, true);
  assertEquals(validarPedido(POLITICA_PADRAO, FUSO, "2026-10-05", "09:30", null, agora).ok ? "" : (validarPedido(POLITICA_PADRAO, FUSO, "2026-10-05", "09:30", null, agora) as { codigo: string }).codigo, "minimum_notice");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-04", "10:00", null, agora) as { codigo: string }).codigo, "date_in_past");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-10", "10:00", null, agora) as { codigo: string }).codigo, "weekday_not_allowed");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "17:45", null, agora) as { codigo: string }).codigo, "outside_business_hours");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2026-10-06", "10:00", 5, agora) as { codigo: string }).codigo, "invalid_duration");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "2027-01-06", "10:00", null, agora) as { codigo: string }).codigo, "maximum_advance");
  assertEquals((validarPedido(POLITICA_PADRAO, FUSO, "amanhã", "10h", null, agora) as { codigo: string }).codigo, "invalid_date_time");
});

Deno.test("evidência literal precisa estar nas últimas mensagens do lead, sem acento e sem maiúscula", () => {
  const historico = ["oi, quero saber preços", "Pode ser terça às 10h? Fechado então, terça 10h."];
  assertEquals(evidenciaConfere("fechado então, terça 10h", historico), true);
  assertEquals(evidenciaConfere("FECHADO ENTAO, TERCA 10H", historico), true);
  assertEquals(evidenciaConfere("quinta às 14h", historico), false);
  assertEquals(evidenciaConfere("oi", historico), false);
  assertEquals(evidenciaConfere("", historico), false);
});

// --- Quem já tem reunião marcada e pede outro horário ---

/** Um dia de semana daqui a pouco, dentro da política padrão. */
const diaUtil = (() => {
  const d = new Date(Date.now() + 5 * 86_400_000);
  while ([0, 6].includes(partesNoFuso(d, FUSO).diaSemana)) d.setTime(d.getTime() + 86_400_000);
  const p = partesNoFuso(d, FUSO);
  return `${p.ano}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
})();
const as = (hora: string) => instanteNoFuso(diaUtil, hora, FUSO)!;
const reuniao = (id: string, de: string, ate: string) => ({ id, starts_at: as(de).toISOString(), ends_at: as(ate).toISOString(), owner_id: "dona" });

/** O banco com a reunião do cliente (14h às 15h), as outras da dona e o calendário dela, que traz também a do cliente. */
function agendaDa(outras: ReturnType<typeof reuniao>[], calendario: [string, string][] = [], falha = false, maisDoCliente: ReturnType<typeof reuniao>[] = []) {
  const doCliente = reuniao("m1", "14:00", "15:00");
  const deQuem = (p: Pedido, filtro: string, coluna: string) => p.filtros.some(([f, c]) => f === filtro && c === coluna);
  const banco = bancoFalso((p) => {
    if (p.tabela === "organizations") return { timezone: FUSO };
    if (p.tabela === "calendar_integrations") return calendario.length ? { id: "i1", grant_id: "g1", account_email: "dona@exemplo.com" } : null;
    if (p.tabela === "agent_action_runs") return { id: "r1" };
    if (p.tabela !== "appointments" || p.acao !== "select") return null;
    if (deQuem(p, "eq", "contact_id")) return [doCliente, ...maisDoCliente];
    if (deQuem(p, "eq", "id")) return null;
    if (falha) return new Error("sem banco");
    return deQuem(p, "neq", "id") ? outras : [doCliente, ...maisDoCliente, ...outras];
  }, { get_org_api_key: () => "chave" });
  globalThis.fetch = (() => Promise.resolve(Response.json({
    data: [{ time_slots: calendario.map(([de, ate]) => ({ start_time: as(de).getTime() / 1000, end_time: as(ate).getTime() / 1000, status: "busy" })) }],
  }))) as typeof fetch;
  const amb = { orgId: "o1", conversationId: "c1", contactId: "p1", sourceMessageId: "s1", dealId: null, mensagensDoLead: [`pode ser ${diaUtil} sim, combinado`, "preciso cancelar a reunião"], nomeContato: "Ana" };
  return {
    banco,
    usar: async (nome: string, args: Record<string, unknown>) => JSON.parse(await executarFerramentaAgenda(banco.admin, amb, nome, args)) as Record<string, unknown>,
  };
}

Deno.test("a própria reunião não ocupa o horário que o cliente pede no lugar dela", async () => {
  const { usar } = agendaDa([]);
  const r = await usar("consultar_disponibilidade", { data: diaUtil, hora: "14:30" });
  assertEquals(r.disponivel, true);
  // A IA fica sabendo que é troca de horário, e não reunião nova.
  assertEquals(String(r.reuniao_marcada).includes("14:00"), true);
  assertEquals(String(r.instrucao).includes("remarcar_reuniao"), true);
});

Deno.test("com o calendário ligado, a reunião do cliente também sai de lá, e o resto continua ocupado", async () => {
  // O calendário junta a do cliente (14h às 15h) com outra que vai até as 16h.
  const { usar } = agendaDa([], [["14:00", "16:00"]]);
  assertEquals((await usar("consultar_disponibilidade", { data: diaUtil, hora: "14:00" })).disponivel, false);
  assertEquals((await usar("consultar_disponibilidade", { data: diaUtil, hora: "15:30" })).motivo, "o calendário do responsável está ocupado nesse horário");
  const so = agendaDa([], [["14:00", "15:00"]]);
  assertEquals((await so.usar("consultar_disponibilidade", { data: diaUtil, hora: "14:30" })).disponivel, true);
  assertEquals((await so.usar("remarcar_reuniao", { nova_data: diaUtil, nova_hora: "14:30", evidencia: "combinado" })).ok, true);
});

Deno.test("remarcar para o horário de outra pessoa é recusado, com alternativas", async () => {
  const { usar, banco } = agendaDa([reuniao("m2", "16:00", "17:00")]);
  const r = await usar("remarcar_reuniao", { nova_data: diaUtil, nova_hora: "16:30", evidencia: "combinado" });
  assertEquals([r.ok, r.motivo], [false, "já existe uma reunião nesse horário"]);
  assertEquals((r.alternativas as string[]).length > 0, true);
  assertEquals(banco.gravados("appointments", "update"), []);
});

Deno.test("agenda que não deu para ler não vira horário livre", async () => {
  const { usar } = agendaDa([], [], true);
  assertEquals((await usar("consultar_disponibilidade", { data: diaUtil, hora: "10:00" })).disponivel, null);
  assertEquals((await usar("remarcar_reuniao", { nova_data: diaUtil, nova_hora: "10:00", evidencia: "combinado" })).ok, false);
});

Deno.test("com duas reuniões marcadas, a IA pergunta qual em vez de mexer na mais próxima", async () => {
  const { usar, banco } = agendaDa([], [], false, [reuniao("m9", "17:00", "17:30")]);
  const pedidos = [
    await usar("cancelar_reuniao", { evidencia: "cancelar a reunião" }),
    await usar("remarcar_reuniao", { nova_data: diaUtil, nova_hora: "10:00", evidencia: "combinado" }),
    // Uma que já não está marcada (a IA repetiu o cancelamento de antes) também não leva a outra junto.
    await usar("cancelar_reuniao", { reuniao_id: "de-antes", evidencia: "cancelar a reunião" }),
  ];
  for (const r of pedidos) {
    assertEquals(r.ok, false);
    assertEquals((r.reunioes as { reuniao_id: string }[]).map((m) => m.reuniao_id), ["m1", "m9"]);
  }
  assertEquals(banco.gravados("appointments", "update"), []);
  const consulta = await usar("consultar_disponibilidade", { data: diaUtil, hora: "10:00" });
  assertEquals((consulta.reunioes_marcadas as unknown[]).length, 2);
});

Deno.test("a reunião apontada pelo cliente é a que muda, com a duração dela", async () => {
  const { usar, banco } = agendaDa([], [], false, [reuniao("m9", "17:00", "17:30")]);
  assertEquals((await usar("consultar_disponibilidade", { data: diaUtil, hora: "17:15", reuniao_id: "m9" })).disponivel, true);
  assertEquals((await usar("remarcar_reuniao", { reuniao_id: "m9", nova_data: diaUtil, nova_hora: "10:00", evidencia: "combinado" })).ok, true);
  assertEquals(banco.gravados("appointments", "update").map((p) => [p.starts_at, p.ends_at]), [[as("10:00").toISOString(), as("10:30").toISOString()]]);
  const cancelada = await usar("cancelar_reuniao", { reuniao_id: "m9", evidencia: "cancelar a reunião" });
  assertEquals([cancelada.ok, cancelada.reuniao_id, String(cancelada.era).includes("17:00")], [true, "m9", true]);
});
