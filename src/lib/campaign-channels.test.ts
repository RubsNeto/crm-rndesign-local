// Por onde cada canal pode mandar uma campanha, e o que a tela diz quando não pode.
import { describe, expect, it } from "vitest";
import {
  canaisDaCampanha, contasComModelos, opcoesDeEnvio, requiresTemplate, todasSoRespondem, type ContaDaCampanha,
} from "./campaign-channels";

const conta = (id: string, extra: Partial<ContaDaCampanha> = {}): ContaDaCampanha =>
  ({ id, provider: "meta_official", channel: "whatsapp", role: "ativo", is_active: true, label: id, detalhe: "", ...extra });

describe("opcoesDeEnvio", () => {
  it("cada conta ligada do canal é uma opção, e o provedor sem conta diz o que falta", () => {
    const opcoes = opcoesDeEnvio("whatsapp", [conta("a"), conta("b", { role: "ambos" }), conta("desligada", { is_active: false })]);
    expect(opcoes.map((o) => [o.provider, o.conta?.id ?? null, o.motivo])).toEqual([
      ["meta_official", "a", null],
      ["meta_official", "b", null],
      ["zernio", null, "Nenhuma conta deste canal está ligada no Zernio."],
    ]);
  });

  it("a que só responde aparece, com o que mudar para ela servir", () => {
    expect(opcoesDeEnvio("whatsapp", [conta("a", { role: "passivo" })])[0].motivo).toMatch(/só responde.*Configurações › Canais/);
  });
});

describe("canaisDaCampanha", () => {
  it("só os canais em que dá para começar conversa", () => {
    const zernio = (channel: string) => conta(channel, { provider: "zernio", channel });
    // Instagram, Messenger e Telegram só deixam responder quem escreveu primeiro.
    expect(canaisDaCampanha(["instagram", "facebook", "telegram", "whatsapp", "twitter", "bluesky", "reddit"].map(zernio)))
      .toEqual(["whatsapp", "twitter", "bluesky", "reddit"]);
  });

  it("a Evolution nunca manda em massa: o WhatsApp bloqueia o número", () => {
    expect(canaisDaCampanha([conta("a", { provider: "evolution" })])).toEqual([]);
  });
});

it("todas só respondem é diferente de não ter conta", () => {
  expect(todasSoRespondem([conta("a", { role: "passivo" })])).toBe(true);
  expect(todasSoRespondem([conta("a", { role: "passivo" }), conta("b")])).toBe(false);
  expect(todasSoRespondem([])).toBe(false);
  expect(todasSoRespondem([conta("a", { provider: "evolution", role: "passivo" })])).toBe(false);
});

it("o modelo só é obrigatório no WhatsApp pelo Zernio", () => {
  expect([requiresTemplate("whatsapp", "zernio"), requiresTemplate("whatsapp", "meta_official"), requiresTemplate("twitter", "zernio")])
    .toEqual([true, false, false]);
});

it("têm modelos os números do WhatsApp na API oficial e no Zernio", () => {
  const contas = [conta("a"), conta("b", { provider: "zernio" }), conta("c", { provider: "evolution" }), conta("d", { provider: "zernio", channel: "instagram" }), conta("e", { is_active: false })];
  expect(contasComModelos(contas).map((c) => c.id)).toEqual(["a", "b"]);
});
