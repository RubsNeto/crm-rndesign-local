// A conta ainda recebe e envia? (_shared/saudeCanal.ts)
import { describe, expect, it, vi } from "vitest";
import {
  conferirEvolution, conferirMeta, EM_ORDEM, estadoNoZernio, listarContasNoZernio, quedaDaEvolution, quedaNoZernio,
} from "../../supabase/functions/_shared/saudeCanal";

AbortSignal.timeout ??= () => new AbortController().signal;

const respondendo = (...respostas: ([number, unknown] | null)[]) => {
  const buscar = vi.fn(async () => {
    const r = respostas.shift();
    if (!r) throw new Error("fora do ar");
    return new Response(JSON.stringify(r[1]), { status: r[0] });
  });
  return buscar as unknown as typeof fetch & typeof buscar;
};
const EVO = { server_url: "https://evo", api_key: "k", instance_name: "vendas" };

describe("Evolution", () => {
  it.each([
    ["conectada", [200, { instance: { state: "open" } }], EM_ORDEM],
    ["chave recusada: certeza", [401, {}], { estado: "desconectada", certo: true }],
    ["número apagado no servidor: certeza", [404, { response: { message: ['The "vendas" instance does not exist'] } }], { estado: "desconectada", certo: true }],
    // Servidor reiniciando também responde 404 e 502.
    ["404 de um servidor reiniciando: talvez", [404, { message: "Not Found" }], { estado: "desconectada", certo: false }],
    ["fora da conexão: talvez", [200, { instance: { state: "connecting" } }], { estado: "desconectada", certo: false }],
    ["servidor fora do ar: talvez", null, { estado: "desconectada", certo: false }],
  ] as const)("%s", async (_caso, resposta, esperado) => {
    expect(await conferirEvolution(respondendo(resposta as [number, unknown] | null), EVO)).toMatchObject(esperado);
  });
  it("o aviso de queda diz se a pessoa saiu ou se é passageira", () => {
    expect(quedaDaEvolution(401)).toMatchObject({ certo: true, motivo: expect.stringContaining("Leia o QR Code de novo") });
    expect(quedaDaEvolution(403).motivo).toContain("bloqueou este número");
    expect(quedaDaEvolution(428)).toMatchObject({ certo: false });
  });
});

describe("Meta", () => {
  const conta = { phone_number_id: "1", access_token: "t" };
  it("acesso vencido ou sem permissão caiu; Meta fora do ar não diz nada da conta", async () => {
    expect(await conferirMeta(respondendo([200, { id: "1" }]), conta)).toEqual(EM_ORDEM);
    expect((await conferirMeta(respondendo([401, { error: { code: 190 } }]), conta))?.motivo).toContain("venceu");
    expect((await conferirMeta(respondendo([400, { error: { code: 100 } }]), conta))?.motivo).toContain("não alcança mais este número");
    expect(await conferirMeta(respondendo([429, { error: { code: 4 } }]), conta)).toBeNull();
    expect(await conferirMeta(respondendo(null), conta)).toBeNull();
  });
});

describe("Zernio", () => {
  const conta = { api_key: "k", profile_id: "p" };
  it("lê todas as páginas antes de dizer que uma conta sumiu", async () => {
    const buscar = respondendo(
      [200, { accounts: [{ _id: "a", isActive: true }], pagination: { nextCursor: "2" } }],
      [200, { accounts: [{ _id: "b", needsReconnection: true }, { _id: "c", isActive: false }] }],
    );
    const lista = (await listarContasNoZernio(buscar, conta))!;
    expect(String((buscar.mock.calls as unknown[][])[1][0])).toContain("cursor=2");
    expect(estadoNoZernio(lista, "a")).toEqual(EM_ORDEM);
    expect(estadoNoZernio(lista, "b").motivo).toContain("reconectar");
    expect(estadoNoZernio(lista, "c").motivo).toContain("inativa");
    expect(estadoNoZernio(lista, "z").motivo).toContain("removida");
  });
  it("lista pela metade não serve; chave recusada derruba todas", async () => {
    expect(await listarContasNoZernio(respondendo([200, { accounts: [], pagination: { nextCursor: "2" } }], null), conta)).toBeNull();
    const recusada = (await listarContasNoZernio(respondendo([401, {}]), conta))!;
    expect(estadoNoZernio(recusada, "a").motivo).toContain("recusou a chave");
  });
  it("aviso na hora", () => {
    expect(quedaNoZernio("intentional").motivo).toContain("no painel do Zernio");
    expect(quedaNoZernio("unintentional").motivo).toContain("perdeu o acesso");
  });
});
