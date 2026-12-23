import { describe, expect, it } from "vitest";
import type { ContaDeCanal } from "@/hooks/useChannelAccounts";
import { contaDosAvisos, contaQueComeca } from "./qualConta";

/** A tela mostra os modelos do número que o servidor vai usar: a regra é uma só. */
const conta = (id: string, provider: string, mais: Partial<ContaDeCanal> = {}) =>
  ({ id, provider, channel: "whatsapp", role: "ambos", is_active: true, notifications_default: false, ...mais }) as ContaDeCanal;

describe("o número que sai quando ninguém escolheu", () => {
  it("para começar conversa: Evolution antes da Meta, Meta antes do Zernio", () => {
    const [z, m, e] = [conta("z", "zernio"), conta("m", "meta_official"), conta("e", "evolution")];
    expect(contaQueComeca([z, m, e])?.id).toBe("e");
    expect(contaQueComeca([z, m])?.id).toBe("m");
    expect(contaQueComeca([z])?.id).toBe("z");
  });

  it("dois do mesmo provedor: vale o primeiro da lista, que é o mais novo", () => {
    expect(contaQueComeca([conta("novo", "zernio"), conta("velho", "zernio")])?.id).toBe("novo");
  });

  it("a que só responde, a desligada e a de outro canal ficam de fora", () => {
    expect(contaQueComeca([
      conta("a", "evolution", { role: "passivo" }), conta("b", "meta_official", { is_active: false }), conta("c", "zernio", { channel: "instagram" }),
    ])).toBeNull();
  });

  it("nos avisos, a marcada em Canais vence, mesmo a que só responde; sem marcação, a que começa conversa", () => {
    const [m, e] = [conta("m", "meta_official", { role: "passivo", notifications_default: true }), conta("e", "evolution")];
    expect(contaDosAvisos([e, m])?.id).toBe("m");
    expect(contaDosAvisos([e, { ...m, notifications_default: false }])?.id).toBe("e");
    expect(contaDosAvisos([{ ...m, notifications_default: false }])).toBeNull();
  });
});
