// A mensagem do cliente entrando no CRM (_shared/mensagemRecebida.ts e conversa.ts).
// As regras do banco são provadas em SQL; aqui, a ordem e o que vai para ele.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bancoFalso, type Responder } from "@/test/bancoFalso";
import { mensagemComArquivo, mensagemDeTexto } from "../../supabase/functions/_shared/mensagemDaConversa";
import { completarRecebida, gravarRecebida, type Recebida } from "../../supabase/functions/_shared/mensagemRecebida";
import type { Anuncio } from "../../supabase/functions/_shared/origemDoLead";

const responderIA = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../supabase/functions/_shared/respostaDaIA.ts", () => ({ responderComIA: responderIA }));

const recebida = (mais: Partial<Recebida> = {}): Recebida => ({
  orgId: "org-1", provider: "evolution", canal: "whatsapp", contaId: "conta-1", remetente: "5511987654321", nome: "Ana", id: "wa-1",
  lida: mensagemDeTexto("Oi")!, enviadaEm: null, chegouEm: new Date("2026-12-21T12:00:00Z"), baixar: async () => null, ...mais,
});
const CONVERSA = { id: "conv-1", status: "ai_active", phone_number: "5511987654321", contact_id: "c1", channel_contact_id: null, provider_conversation_id: null };

/** Um banco em que a conversa já existe, ou nasce quando `conversa` é null. */
function banco(conversa: Record<string, unknown> | null, { responder = (() => null) as Responder, acao = "gravada" } = {}) {
  return bancoFalso((p) => {
    const dado = responder(p);
    if (dado) return dado;
    if (p.tabela === "conversations" && p.acao === "select") return conversa ? [conversa] : [];
    if (p.tabela === "conversations" && p.acao === "insert") return { ...CONVERSA, ...p.dados, id: "conv-nova" };
    if (p.tabela === "contacts" && p.acao === "insert") return { id: "c-novo", avatar_synced_at: null };
    return p.acao === "select" ? [] : null;
  }, {
    registrar_recebida: () => ({ acao, mensagem_id: "msg-1", status: "ai_active" }),
    achar_contato_pelo_telefone: () => null,
    pick_agent_for_channel: () => "u1",
    ia_atende: () => true,
  });
}
// O `rpc` de achar_contato_pelo_telefone é seguido de maybeSingle.
const comMaybeSingle = (b: ReturnType<typeof bancoFalso>, contato: { id: string } | null = null) => {
  const { rpc } = b.admin;
  b.admin.rpc = ((nome: string, args: Record<string, unknown>) => {
    if (nome !== "achar_contato_pelo_telefone") return rpc.call(b.admin, nome, args);
    b.chamadas.push([nome, args]);
    return { maybeSingle: async () => ({ data: contato, error: null }) };
  }) as unknown as typeof rpc;
  return b;
};
const chamada = (b: ReturnType<typeof bancoFalso>, nome: string) => b.chamadas.find(([n]) => n === nome)?.[1];

beforeEach(() => { responderIA.mockClear(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe("gravarRecebida", () => {
  it("quem nunca escreveu vira contato, conversa e negócio, nesta ordem, antes da mensagem", async () => {
    const b = comMaybeSingle(banco(null));
    expect(await gravarRecebida(b.admin, recebida())).toEqual({ mensagemId: "msg-1", conversaId: "conv-nova", contatoId: "c-novo", conversaNova: true, status: "ai_active" });
    expect(b.gravados("contacts")).toEqual([{ first_name: "Ana", status: "lead", source: "whatsapp", org_id: "org-1", whatsapp_phone: "5511987654321" }]);
    expect(b.gravados("conversations")).toEqual([expect.objectContaining({
      contact_id: "c-novo", assigned_to: "u1", status: "ai_active", unread_count: 1, last_message_preview: "Oi", channel_account_id: "conta-1",
    })]);
    expect(chamada(b, "registrar_recebida")).toMatchObject({ p_conversa: "conv-nova", p_id: "wa-1", p_tipo: "text", p_texto: "Oi", p_nova: true });
  });

  it("sem nome, a equipe vê o telefone escrito do jeito que se lê, e o código de um canal não aparece", async () => {
    const zap = comMaybeSingle(banco(null));
    await gravarRecebida(zap.admin, recebida({ nome: null }));
    expect(zap.gravados("contacts")[0]).toMatchObject({ first_name: "(11) 98765-4321", whatsapp_phone: "5511987654321" });
    const insta = comMaybeSingle(banco(null));
    await gravarRecebida(insta.admin, recebida({ provider: "zernio", canal: "instagram", remetente: "17841400008460056", nome: null }));
    expect(insta.gravados("contacts")[0]).toMatchObject({ first_name: "Sem nome" });
  });

  it("quem já é contato pelo telefone não vira outro", async () => {
    const b = comMaybeSingle(banco(null), { id: "c-do-formulario" });
    expect((await gravarRecebida(b.admin, recebida()))?.contatoId).toBe("c-do-formulario");
    expect(b.gravados("contacts")).toEqual([]);
    expect(chamada(b, "achar_contato_pelo_telefone")).toMatchObject({ p_telefone: "5511987654321", p_adotar: true });
  });

  const ANUNCIO: Anuncio = { tipo: "anuncio", id: "120", titulo: "Consulta grátis", texto: "Agende", link: "https://fb.me/a", clique: "ARA" };
  it("quem chega por um anúncio nasce com a campanha, e a mensagem guarda qual foi", async () => {
    const b = comMaybeSingle(banco(null));
    await gravarRecebida(b.admin, recebida({ anuncio: ANUNCIO }));
    expect(b.gravados("contacts")).toEqual([expect.objectContaining({
      source: "meta_ads", custom_fields: expect.objectContaining({ utm_campaign: "Consulta grátis", anuncio_id: "120", utm_medium: "ctwa" }),
    })]);
    expect(chamada(b, "registrar_recebida")).toMatchObject({ p_anuncio: ANUNCIO });
  });
  it("quem já era contato ganha a campanha antes de o negócio nascer, que a leva junto", async () => {
    const b = comMaybeSingle(banco(null), { id: "c-do-formulario" });
    const ordem: string[] = [];
    const { rpc, from } = b.admin;
    b.admin.rpc = ((nome: string, args: Record<string, unknown>) => { ordem.push(nome); return rpc.call(b.admin, nome, args); }) as unknown as typeof rpc;
    b.admin.from = ((tabela: string) => { ordem.push(tabela); return from.call(b.admin, tabela); }) as unknown as typeof from;
    await gravarRecebida(b.admin, recebida({ anuncio: ANUNCIO }));
    expect(chamada(b, "registrar_origem_do_contato")).toMatchObject({ p_org: "org-1", p_contact: "c-do-formulario", p_origem: "meta_ads" });
    expect(ordem.filter((o) => ["registrar_origem_do_contato", "deals", "registrar_recebida"].includes(o))[0]).toBe("registrar_origem_do_contato");
    expect(ordem).toContain("deals");
  });
  it("sem anúncio, nada de campanha", async () => {
    const b = comMaybeSingle(banco(CONVERSA));
    await gravarRecebida(b.admin, recebida());
    expect(chamada(b, "registrar_origem_do_contato")).toBeUndefined();
    expect(chamada(b, "registrar_recebida")).toMatchObject({ p_anuncio: null });
  });

  it("conversa que já existe: só a mensagem, sem sortear atendente de novo", async () => {
    const b = comMaybeSingle(banco(CONVERSA));
    await gravarRecebida(b.admin, recebida());
    expect(chamada(b, "registrar_recebida")).toMatchObject({ p_conversa: "conv-1", p_nova: false });
    expect(chamada(b, "pick_agent_for_channel")).toBeUndefined();
    expect(b.gravados("conversations", "update")).toEqual([]);
  });

  it("reentrega do provedor: nada muda", async () => {
    const b = comMaybeSingle(banco(CONVERSA, { responder: (p) => (p.tabela === "conversation_messages" ? { id: "msg-1" } : null) }));
    expect(await gravarRecebida(b.admin, recebida())).toBeNull();
    expect(b.chamadas).toEqual([]);
  });
  it("duas entregas ao mesmo tempo: o banco diz qual é a repetida", async () => {
    expect(await gravarRecebida(comMaybeSingle(banco(CONVERSA, { acao: "repetida" })).admin, recebida())).toBeNull();
  });
  it("o banco falhou: lança, para o provedor entregar de novo", async () => {
    await expect(gravarRecebida(comMaybeSingle(banco(CONVERSA, { acao: "sem_conversa" })).admin, recebida())).rejects.toThrow("não foi gravada");
  });

  it("a conversa aberta por um modelo ganha o id do Zernio na primeira resposta", async () => {
    const b = comMaybeSingle(banco({ ...CONVERSA, provider_conversation_id: null }));
    await gravarRecebida(b.admin, recebida({ provider: "zernio", conversaNoProvedor: "z-1", idNoCanal: "BR.1" }));
    expect(b.gravados("conversations", "update")).toEqual([{ provider_conversation_id: "z-1", channel_contact_id: "BR.1" }]);
  });

  it("quem escondia o telefone e passou a mostrar: a conversa e o contato guardam o número", async () => {
    const b = comMaybeSingle(banco({ ...CONVERSA, phone_number: "BR.1", channel_contact_id: "BR.1" }));
    await gravarRecebida(b.admin, recebida({ provider: "meta_official", idNoCanal: "BR.1" }));
    expect(b.gravados("conversations", "update")).toEqual([{ phone_number: "5511987654321" }]);
    expect(b.gravados("contacts", "update")).toEqual([{ whatsapp_phone: "5511987654321" }]);
  });

  it("quem não mostra o telefone vira contato do canal, sem número inventado", async () => {
    const b = comMaybeSingle(banco(null));
    await gravarRecebida(b.admin, recebida({ provider: "meta_official", remetente: "BR.1", idNoCanal: "BR.1", nome: null }));
    expect(b.gravados("contacts")).toEqual([expect.objectContaining({ first_name: "Sem nome", custom_fields: { channel: "whatsapp", channel_contact_id: "BR.1" } })]);
    expect(b.gravados("contacts")[0]).not.toHaveProperty("whatsapp_phone");
  });
});

describe("completarRecebida", () => {
  const gravada = { mensagemId: "msg-1", conversaId: "conv-1", contatoId: "c1", conversaNova: false, status: "ai_active" };

  it("a IA responde depois do arquivo e da pontuação", async () => {
    const b = banco(CONVERSA);
    await completarRecebida(b.admin, recebida(), gravada);
    expect(chamada(b, "apply_lead_score")).toMatchObject({ p_contact: "c1", p_event: "message_received" });
    expect(responderIA).toHaveBeenCalledWith(b.admin, "conv-1", "msg-1", recebida().chegouEm);
  });
  it("conversa nova pontua as duas coisas", async () => {
    const b = banco(CONVERSA);
    await completarRecebida(b.admin, recebida(), { ...gravada, conversaNova: true });
    expect(b.chamadas.map(([, a]) => a.p_event)).toEqual(["conversation_started", "message_received"]);
  });
  it("conversa com a equipe: a IA não entra", async () => {
    await completarRecebida(banco(CONVERSA).admin, recebida(), { ...gravada, status: "human_takeover" });
    expect(responderIA).not.toHaveBeenCalled();
  });
  it("o arquivo que falha não cala a IA", async () => {
    const r = recebida({ lida: mensagemComArquivo("audio"), baixar: async () => { throw new Error("fora do ar"); } });
    await completarRecebida(banco(CONVERSA).admin, r, gravada);
    expect(responderIA).toHaveBeenCalled();
  });
});
