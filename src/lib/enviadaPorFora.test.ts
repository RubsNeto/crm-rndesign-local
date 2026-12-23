// O que a equipe respondeu pelo celular (_shared/enviadaPorFora.ts).
import { describe, expect, it, vi } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import { type EnviadaPorFora, registrarEnviadaPorFora } from "../../supabase/functions/_shared/enviadaPorFora";
import { mensagemDeTexto } from "../../supabase/functions/_shared/mensagemDaConversa";

const enviada = (mais: Partial<EnviadaPorFora> = {}): EnviadaPorFora => ({
  orgId: "org-1", provider: "evolution", canal: "whatsapp", contaId: "conta-1", destinatario: "5511987654321", ids: ["wa-1"],
  lida: mensagemDeTexto("Já te respondo")!, origem: "celular", dePessoa: true, quando: new Date(), baixar: async () => null, ...mais,
});

function banco({ conversa = null as { id: string; status: string } | null, contato = null as { id: string } | null } = {}) {
  const b = bancoFalso((p) => {
    if (p.tabela !== "conversations") return null;
    if (p.acao === "insert") return { ...p.dados, id: "conv-nova" };
    return conversa ? [{ ...conversa, phone_number: "5511987654321" }] : [];
  }, { registrar_enviada_por_fora: () => ({ acao: "gravada", mensagem_id: "msg-1" }) });
  const { rpc } = b.admin;
  b.admin.rpc = ((nome: string, args: Record<string, unknown>) =>
    nome === "achar_contato_pelo_telefone" ? { maybeSingle: async () => ({ data: contato, error: null }) } : rpc.call(b.admin, nome, args)) as unknown as typeof rpc;
  return b;
}
const registrar = async (b: ReturnType<typeof banco>, e: EnviadaPorFora) => {
  const esperar = vi.fn(async () => {});
  return { fez: await registrarEnviadaPorFora(b.admin, e, esperar), esperou: esperar.mock.calls.flat() };
};

describe("registrarEnviadaPorFora", () => {
  it("entra na conversa, com de onde saiu", async () => {
    const b = banco({ conversa: { id: "conv-1", status: "human_takeover" } });
    expect(await registrar(b, enviada())).toEqual({ fez: "gravada", esperou: [] });
    expect(b.chamadas).toEqual([["registrar_enviada_por_fora", expect.objectContaining({ p_conversa: "conv-1", p_ids: ["wa-1"], p_texto: "Já te respondo", p_origem: "celular", p_de_pessoa: true })]]);
  });
  it("com a IA na conversa, dá tempo de a mensagem do cliente ser gravada antes", async () => {
    expect((await registrar(banco({ conversa: { id: "conv-1", status: "ai_active" } }), enviada())).esperou).toEqual([4000]);
  });
  it("o que pode ser eco de um envio do CRM espera o CRM gravar o dele", async () => {
    expect((await registrar(banco({ conversa: { id: "conv-1", status: "human_takeover" } }), enviada({ origem: "fora" }))).esperou).toEqual([8000]);
  });
  it("chamou pelo celular quem já é contato: a conversa começa, com a equipe", async () => {
    const b = banco({ contato: { id: "c1" } });
    expect((await registrar(b, enviada())).fez).toBe("gravada");
    expect(b.gravados("conversations")).toEqual([expect.objectContaining({ contact_id: "c1", status: "human_takeover", unread_count: 0 })]);
  });
  it("chamou quem não é contato (a família, um fornecedor): não entra no CRM", async () => {
    const b = banco();
    expect((await registrar(b, enviada())).fez).toBe("sem conversa no CRM");
    expect(b.gravados("conversations")).toEqual([]);
    expect(b.gravados("contacts")).toEqual([]);
  });
  it("só o celular começa conversa: o que veio por fora pode ser um envio do CRM", async () => {
    expect((await registrar(banco({ contato: { id: "c1" } }), enviada({ origem: "fora" }))).fez).toBe("sem conversa no CRM");
  });
  it("histórico antigo entregue ao conectar o número fica de fora", async () => {
    expect((await registrar(banco(), enviada({ quando: new Date(Date.now() - 25 * 3_600_000) }))).fez).toBe("histórico antigo");
    expect((await registrar(banco(), enviada({ ids: [] }))).fez).toBe("sem id do provedor");
  });
});
