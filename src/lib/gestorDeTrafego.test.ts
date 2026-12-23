// O endereço do Gestor de Tráfego vira um destino pronto, e a recusa dele diz o que fazer.
import { describe, expect, it } from "vitest";
import { WEBHOOK_EVENTOS_SAIDA } from "@/hooks/useWebhooks";
import { EVENTOS_DO_GESTOR, ehGestorDeTrafego, recusaDoGestor } from "./gestorDeTrafego";

const TOKEN = "integracoes-entrada/9f2c1b7a-token";

describe("o endereço do Gestor", () => {
  it.each([
    `https://abcdefghijklmnopqrst.supabase.co/functions/v1/${TOKEN}`,
    // A cópia nova do Lovable mostra este endereço.
    `https://c--0b1c2d3e-prod.lovable.cloud/functions/v1/${TOKEN}`,
    `  https://abcdefghijklmnopqrst.supabase.co/functions/v1/${TOKEN}/  `,
  ])("reconhece %s", (url) => expect(ehGestorDeTrafego(url)).toBe(true));

  it.each([
    ["", "vazio"],
    [`http://abcdefghijklmnopqrst.supabase.co/functions/v1/${TOKEN}`, "sem https"],
    ["https://abcdefghijklmnopqrst.supabase.co/functions/v1/integracoes-entrada", "sem o código do fim"],
    ["https://abcdefghijklmnopqrst.supabase.co/functions/v1/integracoes-entrada/", "cortado na barra"],
    [`https://n8n.empresa.com/webhook/${TOKEN}`, "outro caminho"],
    [`https://abcdefghijklmnopqrst.supabase.co/functions/v1/${TOKEN}/negocios`, "caminho a mais"],
    [`https://abcdefghijklmnopqrst.supabase.co/functions/v1/${TOKEN}?x=1`, "com parâmetro"],
  ])("recusa %s (%s)", (url) => expect(ehGestorDeTrafego(url)).toBe(false));

  it("os eventos dele estão na lista dos Webhooks: dá para ver e desmarcar um", () => {
    const lista: string[] = WEBHOOK_EVENTOS_SAIDA.map((e) => e.value);
    expect(EVENTOS_DO_GESTOR.filter((e) => !lista.includes(e))).toEqual([]);
  });
});

describe("a recusa do Gestor", () => {
  it.each([
    ["O destino respondeu HTTP 401", /segredo guardado no Gestor é outro/],
    ["O destino respondeu HTTP 404", /não reconhece este endereço/],
    ["O destino respondeu HTTP 410", /desligada no Gestor/],
    ["O destino respondeu HTTP 503", /ainda não tem o segredo/],
  ])("%s", (mensagem, frase) => expect(recusaDoGestor(new Error(mensagem))).toMatch(frase));

  it("outro motivo fica para a tela", () => {
    expect(recusaDoGestor(new Error("O destino respondeu HTTP 500"))).toBeNull();
    expect(recusaDoGestor(new Error("Failed to fetch"))).toBeNull();
    expect(recusaDoGestor(null)).toBeNull();
  });
});
