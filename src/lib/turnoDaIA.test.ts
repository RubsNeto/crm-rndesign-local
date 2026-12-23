// O que a IA lê, quanto espera e quando chama uma pessoa (ai-reply/turno.ts).
import { describe, expect, it } from "vitest";
import {
  comPalavra, conversaParaIA, deuCerto, esperaAntesDeEnviar, ferramentaDaEquipe, INSTRUCAO_DA_EQUIPE, semResposta, type MensagemDoHistorico,
} from "../../supabase/functions/ai-reply/turno";

let n = 0;
const msg = (mais: Partial<MensagemDoHistorico>): MensagemDoHistorico => ({
  id: `m${++n}`, direction: "inbound", content: "Oi", type: "text", status: null, is_from_ai: null, sent_at: "2026-12-21T12:00:00Z", ...mais,
});

describe("semResposta", () => {
  it("só o que o cliente escreveu desde que começou a esperar", () => {
    const antes = msg({ sent_at: "2026-12-21T11:59:00Z" });
    const primeira = msg({});
    const resposta = msg({ direction: "outbound", sent_at: "2026-12-21T12:00:30Z" });
    const segunda = msg({ sent_at: "2026-12-21T12:01:00Z" });
    // O banco devolve a hora com outro formato de fuso: a comparação é pelo instante.
    expect(semResposta([antes, primeira, resposta, segunda], "2026-12-21T12:00:00+00:00")).toEqual([primeira, segunda]);
  });
  it("ninguém esperando: nada", () => {
    expect(semResposta([msg({})], null)).toEqual([]);
  });
});

describe("comPalavra", () => {
  const pedido = msg({ content: "Quero falar com um ATENDÊNTE" });
  it("acha em qualquer das mensagens sem resposta, sem ligar para acento nem maiúscula", () => {
    expect(comPalavra([pedido, msg({ content: "por favor" })], ["atendente"])).toBe(pedido);
  });
  it("palavra em branco na lista não combina com tudo", () => {
    expect(comPalavra([pedido], ["", "  "])).toBeNull();
    expect(comPalavra([pedido], undefined)).toBeNull();
  });
  it("arquivo sem legenda não quebra", () => {
    expect(comPalavra([msg({ content: null, type: "image" })], ["foto"])).toBeNull();
  });
});

describe("deuCerto", () => {
  it("só o ok da ferramenta: a recusa da agenda não é reunião marcada", () => {
    expect(deuCerto('{"ok":true,"id":"r1"}')).toBe(true);
    for (const recusa of ['{"ok":false,"mensagem":"Horário ocupado"}', '{"erro":"x"}', "null", "Horário ocupado", ""]) expect(deuCerto(recusa)).toBe(false);
  });
});

describe("conversaParaIA", () => {
  it("o que falhou no envio fica de fora: o cliente não viu", () => {
    const lida = conversaParaIA([msg({}), msg({ direction: "outbound", content: "perdida", status: "failed" }), msg({ direction: "outbound", content: "Olá", status: "read" })]);
    expect(lida.slice(0, 2)).toEqual([{ role: "user", content: "Oi" }, { role: "assistant", content: "Olá" }]);
    expect(lida.some((m) => m.content === "perdida")).toBe(false);
  });
  it("arquivo sem legenda vira um aviso; com legenda, vale a legenda", () => {
    const [foto, comLegenda] = conversaParaIA([msg({ content: null, type: "image" }), msg({ content: "meu comprovante", type: "document" })]);
    expect(foto.content).toBe("[O cliente mandou uma foto, que você não consegue abrir.]");
    expect(comLegenda.content).toBe("meu comprovante");
  });
  it("quem veio de um anúncio: a IA sabe do que a pessoa está falando", () => {
    const anuncio = { tipo: "anuncio", titulo: "Consulta grátis", texto: "Só esta semana", link: "https://fb.me/a" };
    const [fala, nossa] = conversaParaIA([msg({ content: "Quero saber mais", anuncio }), msg({ direction: "outbound", content: "Claro", anuncio })]);
    expect(fala).toEqual({ role: "user", content: '[O cliente chegou pelo anúncio: "Consulta grátis. Só esta semana"]\nQuero saber mais' });
    expect(nossa.content).toBe("Claro");
  });
  it("a primeira é sempre do cliente, como a Anthropic exige", () => {
    expect(conversaParaIA([msg({ direction: "outbound", content: "Promoção" })])[0]).toEqual({ role: "user", content: "[Conversa em andamento.]" });
    expect(conversaParaIA([])).toHaveLength(1);
  });
  it("a última também: a saudação automática que sai depois do \"Oi\" não derruba a resposta", () => {
    const saudacao = msg({ direction: "outbound", content: "Olá! Já vamos te atender." });
    expect(conversaParaIA([msg({}), saudacao]).at(-1)).toEqual({ role: "user", content: "[O cliente ainda espera uma resposta.]" });
    expect(conversaParaIA([saudacao, msg({})]).at(-1)).toEqual({ role: "user", content: "Oi" });
  });
});

describe("esperaAntesDeEnviar", () => {
  const agora = Date.parse("2026-12-21T12:00:10Z");
  it("o maior entre o tempo de digitar e o que falta do intervalo", () => {
    expect(esperaAntesDeEnviar({ digitando: 3000, intervalo: 0, agora })).toBe(3000);
    expect(esperaAntesDeEnviar({ digitando: 3000, intervalo: 15_000, ultimaResposta: "2026-12-21T12:00:00Z", agora })).toBe(5000);
    expect(esperaAntesDeEnviar({ digitando: 0, intervalo: 5000, ultimaResposta: "2026-12-21T12:00:00Z", agora })).toBe(0);
  });
  it("nunca passa de 20 segundos: a function tem hora para acabar", () => {
    expect(esperaAntesDeEnviar({ digitando: 0, intervalo: 600_000, ultimaResposta: "2026-12-21T12:00:00Z", agora })).toBe(20_000);
  });
});

describe("a IA chama a equipe", () => {
  it("o interruptor de insatisfação muda quando ela chama", () => {
    expect(ferramentaDaEquipe(true).description).toContain("insatisfeito");
    expect(ferramentaDaEquipe(false).description).not.toContain("insatisfeito");
    expect(INSTRUCAO_DA_EQUIPE).toContain(ferramentaDaEquipe(false).name);
  });
});
