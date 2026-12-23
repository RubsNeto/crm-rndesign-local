// O que a equipe escreve na tela (_shared/envioDaTela.ts): quem pode, o que é recusado
// e o que volta para a tela.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import { enviarDaTela } from "../../supabase/functions/_shared/envioDaTela";

const falso = vi.hoisted(() => ({
  sessao: vi.fn(), enxerga: vi.fn(), enviar: vi.fn(), reenviar: vi.fn(),
}));
vi.mock("../../supabase/functions/_shared/usuario.ts", () => ({ usuarioAtivo: falso.sessao }));
vi.mock("../../supabase/functions/_shared/carteira.ts", () => ({
  enxerga: falso.enxerga, FORA_DA_CARTEIRA: { conversations: "Esta conversa é de outra pessoa." },
}));
vi.mock("../../supabase/functions/_shared/entrega.ts", () => ({
  COLUNAS_DO_ENVIO: "*", enviarNaConversa: falso.enviar, reenviarNaConversa: falso.reenviar,
}));

const CONVERSA = { id: "conv-1", org_id: "org-1", is_demo: false };
const ENVIO = "7b1f0d5e-9a3c-4c67-8e21-5f0c2b9d4a11";
const GRAVADA = { id: ENVIO, conversation_id: "conv-1", content: "Oi", status: "sent" };
const PEDIDO = { conversation_id: "conv-1", content: "Oi", envio_id: ENVIO };
let conversa: Record<string, unknown> | null;
/** A mensagem que já está na conversa com o id deste envio. */
let jaPedida: Record<string, unknown> | null;
let reservas: Record<string, unknown>[];
let temVaga: (chave: string) => boolean;

async function pedir(corpo: unknown) {
  const { admin } = bancoFalso(({ tabela }) => (tabela === "conversation_messages" ? jaPedida : conversa), {
    reservar_pedido_de_token: (args) => { reservas.push(args); return temVaga(String(args._chave)); },
  });
  const r = await enviarDaTela(new Request("https://x/f", { method: "POST", body: JSON.stringify(corpo) }), () => admin);
  return { status: r.status, corpo: await r.json() };
}

beforeEach(() => {
  conversa = CONVERSA;
  jaPedida = null;
  reservas = [];
  temVaga = () => true;
  falso.sessao.mockReset().mockResolvedValue({ ok: true, usuario: { userId: "u1", orgId: "org-1", ehAdmin: false } });
  falso.enxerga.mockReset().mockResolvedValue(true);
  falso.enviar.mockReset().mockResolvedValue({ ok: true, providerMessageId: "m1", mensagemId: ENVIO, mensagem: GRAVADA });
  falso.reenviar.mockReset().mockResolvedValue({ ok: true, providerMessageId: "m2", mensagemId: ENVIO, mensagem: GRAVADA });
});

describe("enviarDaTela", () => {
  it("manda em nome de quem escreveu, com o id que a tela deu, e devolve a mensagem gravada", async () => {
    expect(await pedir(PEDIDO)).toEqual({ status: 200, corpo: { ok: true, mensagem: GRAVADA } });
    expect(falso.enviar).toHaveBeenCalledWith(expect.anything(), CONVERSA, { id: ENVIO, texto: "Oi", sent_by: "u1" });
  });
  it.each([[undefined], ["123"], [{ id: 1 }]])("sem um id que preste (%o), o banco escolhe o dele", async (envio_id) => {
    expect((await pedir({ ...PEDIDO, envio_id })).status).toBe(200);
    expect(falso.enviar).toHaveBeenCalledWith(expect.anything(), CONVERSA, { texto: "Oi", sent_by: "u1" });
  });

  it.each([
    ["sem sessão", () => falso.sessao.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." }), 401],
    ["conversa que não existe", () => { conversa = null; }, 404],
    ["conversa de outra empresa", () => { conversa = { ...CONVERSA, org_id: "outra" }; }, 403],
    ["conversa fora da carteira", () => falso.enxerga.mockResolvedValue(false), 403],
    ["passou do teto", () => { temVaga = () => false; }, 429],
  ])("%s: nada sai", async (_caso, preparar, status) => {
    preparar();
    expect((await pedir({ conversation_id: "conv-1", content: "Oi" })).status).toBe(status);
    expect(falso.enviar).not.toHaveBeenCalled();
  });

  it.each([[{ content: "Oi" }], [{ conversation_id: "conv-1", content: "   " }], [{ conversation_id: "conv-1", content: "a".repeat(4097) }]])(
    "pedido incompleto ou longo demais é recusado antes de gastar vaga", async (corpo) => {
      expect((await pedir(corpo)).status).toBe(400);
      expect(reservas).toEqual([]);
    });

  it("a falha volta com o motivo e a mensagem que ficou na conversa", async () => {
    const mensagem = { ...GRAVADA, status: "failed", erro_do_envio: "Este número não tem WhatsApp." };
    falso.enviar.mockResolvedValue({ ok: false, motivo: "Este número não tem WhatsApp.", codigo: 131026, mensagemId: ENVIO, mensagem });
    expect(await pedir(PEDIDO)).toEqual({ status: 400, corpo: { error: "Este número não tem WhatsApp.", code: 131026, mensagem } });
  });

  it("saiu e não gravou: não é erro, para ninguém mandar de novo", async () => {
    falso.enviar.mockResolvedValue({ ok: true, providerMessageId: "m1", mensagemId: null, semRegistro: true });
    expect(await pedir({ conversation_id: "conv-1", content: "Oi" })).toMatchObject({ status: 200, corpo: { ok: true, warning: expect.any(String) } });
  });

  it("conversa de exemplo não gasta vaga", async () => {
    conversa = { ...CONVERSA, is_demo: true };
    await pedir({ conversation_id: "conv-1", content: "Oi" });
    expect(reservas).toEqual([]);
  });

  describe("a mesma mensagem pedida de novo", () => {
    it("já saiu, e só a resposta se perdeu: devolve a que está na conversa, sem mandar outra", async () => {
      jaPedida = { ...GRAVADA, status: "delivered" };
      expect(await pedir(PEDIDO)).toEqual({ status: 200, corpo: { ok: true, mensagem: jaPedida } });
      expect(falso.enviar).not.toHaveBeenCalled();
      expect(falso.reenviar).not.toHaveBeenCalled();
      expect(reservas).toEqual([]);
    });
    it("tinha falhado: sai de novo na mesma mensagem", async () => {
      jaPedida = { ...GRAVADA, status: "failed" };
      expect(await pedir(PEDIDO)).toMatchObject({ status: 200, corpo: { ok: true, mensagem: GRAVADA } });
      expect(falso.reenviar).toHaveBeenCalledWith(expect.anything(), CONVERSA, ENVIO);
      expect(falso.enviar).not.toHaveBeenCalled();
    });
    it.each([
      ["a primeira ainda espera o provedor", "sent", `envio:${ENVIO}`],
      ["dois cliques em Tentar de novo", "failed", `reenvio:${ENVIO}`],
    ])("%s: a segunda é recusada", async (_caso, status, chaveOcupada) => {
      jaPedida = status === "failed" ? { ...GRAVADA, status } : null;
      temVaga = (chave) => chave !== chaveOcupada;
      expect(await pedir(PEDIDO)).toMatchObject({ status: 429, corpo: { error: expect.stringContaining("já está sendo enviada") } });
      expect(falso.enviar).not.toHaveBeenCalled();
      expect(falso.reenviar).not.toHaveBeenCalled();
      // A recusada não gasta o teto da pessoa.
      expect(reservas).toHaveLength(1);
    });
    it("outra pessoa já reenviou: avisa", async () => {
      jaPedida = { ...GRAVADA, status: "failed" };
      falso.reenviar.mockResolvedValue(null);
      expect(await pedir(PEDIDO)).toEqual({ status: 409, corpo: { error: "Esta mensagem já foi enviada." } });
    });
  });

  it.each(["evolution-send-message", "meta-send-message", "zernio-send-message"])("%s usa este caminho", (nome) => {
    expect(readFileSync(`supabase/functions/${nome}/index.ts`, "utf8")).toContain("enviarDaTela(");
  });
});
