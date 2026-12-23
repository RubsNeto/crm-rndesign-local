// O modelo aprovado de quem dispara (_shared/templateWhatsapp.ts): lido uma vez no
// provedor e preenchido para cada pessoa.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bancoFalso } from "@/test/bancoFalso";
import type { ContaCanal } from "../../supabase/functions/_shared/canal";
import { modeloPara, prepararModelo } from "../../supabase/functions/_shared/templateWhatsapp";
import { valoresDaPessoa } from "../../supabase/functions/_shared/textoComVariaveis";
import { enviarWhatsappOrg } from "../../supabase/functions/_shared/whatsappOrg";

AbortSignal.timeout ??= () => new AbortController().signal;

const META = { phone_number_id: "111", access_token: "token", business_account_id: "222" };
const conta = { id: "conta-1", org_id: "org-1", provider: "meta_official", channel: "whatsapp", meta: META, zernio: null, evolution: null } as unknown as ContaCanal;
const MODELO = { name: "retomada", language: "pt_BR", status: "APPROVED", components: [{ type: "BODY", text: "Oi {{1}}, da {{2}}. Podemos retomar?" }] };
const ESCOLHIDO = { nome: "retomada", idioma: "pt_BR" };

let respostas: Response[];
let corpos: unknown[];
beforeEach(() => {
  respostas = [];
  corpos = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (init.body) corpos.push(JSON.parse(String(init.body)));
    return respostas.shift() ?? new Response("{}", { status: 500 });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const lista = (...modelos: unknown[]) => respostas.push(new Response(JSON.stringify({ data: modelos })));

describe("prepararModelo", () => {
  const ler = () => prepararModelo(bancoFalso().admin, conta, ESCOLHIDO);

  it("lê uma vez e serve para todo mundo, com espaço e quebra de linha arrumados", async () => {
    lista(MODELO);
    const lido = await ler();
    if ("erro" in lido) throw new Error(lido.erro);
    expect(lido(["Ana\n", " Acme  do Sul "])).toMatchObject({ params: ["Ana", "Acme do Sul"], texto: "Oi Ana, da Acme do Sul. Podemos retomar?" });
    expect(lido(["Bia", "Acme"])).toMatchObject({ params: ["Bia", "Acme"] });
    expect(lido(["Ana"])).toHaveProperty("erro");
  });
  it.each([
    ["apagado na conta do WhatsApp", [{ ...MODELO, name: "outro" }], "não existe mais"],
    ["em outro idioma", [{ ...MODELO, language: "en" }], "não existe mais"],
  ])("modelo %s", async (_caso, modelos, erro) => {
    lista(...modelos);
    expect(await ler()).toEqual({ erro: expect.stringContaining(erro) });
  });
  it("acesso vencido diz o que fazer", async () => {
    respostas.push(new Response(JSON.stringify({ error: { code: 190, message: "Error validating access token" } }), { status: 401 }));
    expect(await ler()).toEqual({ erro: "O acesso da Meta venceu. Um administrador precisa reconectar em Configurações > Canais." });
  });
});

describe("modeloPara", () => {
  const variaveis = [{ fonte: "nome" as const, valor: "" }, { fonte: "empresa" as const, valor: "" }];
  it("contato sem o dado que o modelo usa: diz qual, em vez de mandar com um buraco", async () => {
    lista(MODELO);
    const lido = await prepararModelo(bancoFalso().admin, conta, ESCOLHIDO);
    if ("erro" in lido) throw new Error(lido.erro);
    expect(modeloPara(lido, variaveis, valoresDaPessoa({ first_name: "Ana", empresa: "Acme" }))).toMatchObject({ params: ["Ana", "Acme"] });
    expect(modeloPara(lido, variaveis, valoresDaPessoa({ first_name: "Ana" }))).toEqual({ erro: "O contato está sem empresa, e o modelo usa esse dado." });
    expect(modeloPara(lido, null, {})).toEqual({ erro: "As variáveis do modelo precisam ser escolhidas de novo." });
  });
});

// Lembrete de reunião e aviso à equipe (_shared/whatsappOrg.ts).
describe("enviarWhatsappOrg", () => {
  const banco = (linha: Record<string, unknown> | null, conversa: { id: string } | null = null) => bancoFalso((p) => {
    if (p.tabela === "channel_accounts") return linha ? [linha] : [];
    if (p.tabela === "conversations" && p.acao === "select") return conversa ? [{ ...conversa, status: "human_takeover", phone_number: "5511987654321" }] : [];
    if (p.tabela === "conversation_messages") return { id: "msg-1" };
    return null;
  });
  const EVOLUTION = {
    id: "conta-1", org_id: "org-1", provider: "evolution", channel: "whatsapp", role: "ambos", is_active: true, notifications_default: true,
    evolution: { server_url: "https://evo", api_key: "k", instance_name: "v", is_active: true },
  };
  const DA_META = { ...EVOLUTION, provider: "meta_official", evolution: null, meta: { ...META, is_active: true } };
  const NUMERO = "5511987654321";

  it("lembrete aparece na conversa que já existe, marcado como lembrete", async () => {
    respostas.push(new Response(JSON.stringify({ key: { id: "wa-1" } })));
    const b = banco(EVOLUTION, { id: "conv-1" });
    expect((await enviarWhatsappOrg(b.admin, "org-1", NUMERO, "Sua reunião é amanhã", null, { naConversa: true })).ok).toBe(true);
    expect(b.gravados("conversation_messages")).toEqual([expect.objectContaining({ conversation_id: "conv-1", origem: "lembrete", content: "Sua reunião é amanhã", provider_message_id: "wa-1" })]);
    expect(b.chamadas).toEqual([]);
  });
  it.each([["sem conversa", null, true], ["aviso à equipe", { id: "conv-1" }, false]])(
    "%s: só o registro do envio, para não parecer escrito no celular", async (_caso, conversa, naConversa) => {
      respostas.push(new Response(JSON.stringify({ key: { id: "wa-1" } })));
      const b = banco(EVOLUTION, conversa);
      await enviarWhatsappOrg(b.admin, "org-1", NUMERO, "Lead novo", null, { naConversa });
      expect(b.gravados("conversation_messages")).toEqual([]);
      expect(b.chamadas).toEqual([["registrar_envio_do_crm", { p_org: "org-1", p_ids: ["wa-1"] }]]);
    });
  it("pela API oficial, o texto vai numa variável do modelo, em uma linha só", async () => {
    respostas.push(new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] })));
    await enviarWhatsappOrg(banco(DA_META).admin, "org-1", NUMERO, "Lead novo\n\nAna Souza", "aviso");
    expect(corpos[0]).toMatchObject({ template: { name: "aviso", components: [{ parameters: [{ text: "Lead novo Ana Souza" }] }] } });
  });
  it("sem canal ou sem o modelo que a API oficial exige, diz o que falta", async () => {
    expect((await enviarWhatsappOrg(banco(null).admin, "org-1", NUMERO, "x", null)).motivo).toContain("Nenhum canal de WhatsApp");
    expect((await enviarWhatsappOrg(banco(DA_META).admin, "org-1", NUMERO, "x", null)).motivo).toContain("precisa de um modelo aprovado");
    expect(corpos).toEqual([]);
  });
});
