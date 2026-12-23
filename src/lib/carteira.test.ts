// _shared/carteira.ts: a function confere com o login da pessoa, não com a
// chave do servidor, se o cliente está na carteira dela.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { enxerga, type AmbienteDaCarteira } from "../../supabase/functions/_shared/carteira";

// O jsdom não tem AbortSignal.timeout; o Deno e o Node têm.
AbortSignal.timeout ??= () => new AbortController().signal;

const pedido = () => new Request("https://x/functions/v1/voice", { method: "POST", headers: { Authorization: "Bearer da-pessoa" } });
const ambiente = (resposta: Response) => {
  const buscar = vi.fn(async () => resposta);
  return { a: { url: "https://banco", chavePublica: "publica", buscar } as unknown as AmbienteDaCarteira, buscar };
};
const linhas = (l: unknown, status = 200) => new Response(JSON.stringify(l), { status });

describe("enxerga", () => {
  it("pergunta ao banco com o login da pessoa e a chave pública", async () => {
    const { a, buscar } = ambiente(linhas([{ id: "c1" }]));
    expect(await enxerga(pedido(), { ehAdmin: false }, "conversations", "c1", a)).toBe(true);
    const [url, opcoes] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://banco/rest/v1/conversations?select=id&limit=1&id=eq.c1");
    expect(opcoes.headers).toEqual({ apikey: "publica", Authorization: "Bearer da-pessoa" });
  });
  it("linha que a política não entrega: não enxerga", async () => {
    expect(await enxerga(pedido(), { ehAdmin: false }, "deals", "d1", ambiente(linhas([])).a)).toBe(false);
  });
  it("administrador vê tudo, sem gastar a consulta", async () => {
    const { a, buscar } = ambiente(linhas([]));
    expect(await enxerga(pedido(), { ehAdmin: true }, "contacts", "c1", a)).toBe(true);
    expect(buscar).not.toHaveBeenCalled();
  });
  it("banco fora do ar: lança, e a ação não acontece", async () => {
    await expect(enxerga(pedido(), { ehAdmin: false }, "contacts", "c1", ambiente(linhas({}, 503)).a)).rejects.toThrow("HTTP 503");
  });
});

describe("functions que agem a pedido de alguém logado", () => {
  const fonte = (nome: string) => readFileSync(resolve(__dirname, `../../supabase/functions/${nome}/index.ts`), "utf8");
  // A conferência vem antes de sair qualquer coisa para fora (envio, ligação, IA) ou para o banco.
  it.each([
    ["send-template-message", '"conversations"', "contaDaConversa(admin,"],
    ["send-email", '"contacts"', "await enviarEmail(admin,"],
    ["send-email", '"deals"', "await enviarEmail(admin,"],
    ["predict-deal-close", '"deals"', "deal.ai_close_probability !== null"],
    ["voice", '"contacts"', "/v1/convai/twilio/outbound-call"],
    ["voice", '"calls"', 'status: "canceled"'],
    ["calendar", '"appointments"', "await sincronizarComCalendario(admin, ap.id)"],
  ])("%s confere %s antes de agir", (nome, tabela, acao) => {
    const codigo = fonte(nome);
    const confere = codigo.indexOf(`enxerga(req, sessao.usuario, ${tabela},`);
    expect(confere).toBeGreaterThan(-1);
    expect(codigo.indexOf(acao, confere)).toBeGreaterThan(confere);
    expect(codigo.slice(0, confere)).not.toContain(acao);
  });
});
