// Entregue, lida ou não entregue (_shared/statusDaMensagem.ts).
import { describe, expect, it } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import { aplicarStatus } from "../../supabase/functions/_shared/statusDaMensagem";

const aplicar = async (status: string, motivo?: string, ids: (string | null)[] = ["m1", null]) => {
  const b = bancoFalso();
  await aplicarStatus(b.admin, "org-1", ids, status, motivo);
  return b;
};

describe("aplicarStatus", () => {
  // Os avisos chegam fora de ordem: "entregue" depois de "lida" não pode voltar.
  it.each([
    ["delivered", "(delivered,read,failed)"],
    ["read", "(read,failed)"],
    ["failed", "(failed)"],
  ])("%s não muda quem já está à frente", async (status, bloqueados) => {
    const [pedido] = (await aplicar(status, "x")).pedidos;
    expect(pedido.filtros).toContainEqual(["not", "status", "in", bloqueados]);
    expect(pedido.filtros).toContainEqual(["in", "provider_message_id", ["m1"]]);
    expect(pedido.filtros).toContainEqual(["eq", "org_id", "org-1"]);
  });
  it("áudio ouvido é mensagem lida", async () => {
    expect((await aplicar("played")).gravados("conversation_messages", "update")).toEqual([{ status: "read" }]);
  });
  it("a falha leva o motivo, para a mensagem e para a campanha", async () => {
    const b = await aplicar("failed", "Este número não tem WhatsApp.");
    expect(b.gravados("conversation_messages", "update")).toEqual([{ status: "failed", erro_do_envio: "Este número não tem WhatsApp." }]);
    expect(b.chamadas).toEqual([["registrar_status_da_campanha", { p_org: "org-1", p_ids: ["m1"], p_status: "failed", p_motivo: "Este número não tem WhatsApp." }]]);
  });
  it("situação desconhecida ou sem id não mexe em nada", async () => {
    expect((await aplicar("deleted")).pedidos).toEqual([]);
    expect((await aplicar("read", undefined, [null])).pedidos).toEqual([]);
  });
});
