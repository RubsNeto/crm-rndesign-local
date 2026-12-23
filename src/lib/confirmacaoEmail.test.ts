import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { cadastroRepetido, ehEmailNaoConfirmado, ESPERA_REENVIO_S, segundosParaReenviar } from "./confirmacaoEmail";

describe("ehEmailNaoConfirmado", () => {
  it("o código do Auth basta, com qualquer mensagem", () => {
    expect(ehEmailNaoConfirmado({ code: "email_not_confirmed", message: "qualquer coisa" })).toBe(true);
  });

  it("a mensagem antiga, como objeto ou como texto, sem o código", () => {
    expect(ehEmailNaoConfirmado({ message: "Email not confirmed" })).toBe(true);
    expect(ehEmailNaoConfirmado("Email not confirmed")).toBe(true);
  });

  it("os outros erros do login não contam", () => {
    expect(ehEmailNaoConfirmado({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(false);
    expect(ehEmailNaoConfirmado("Invalid login credentials")).toBe(false);
    expect(ehEmailNaoConfirmado(null)).toBe(false);
    expect(ehEmailNaoConfirmado(undefined)).toBe(false);
    expect(ehEmailNaoConfirmado({ code: 42 })).toBe(false);
  });
});

describe("cadastroRepetido", () => {
  const CRIADA = "2026-12-22T12:00:00.100Z";

  it("a conta que acabou de nascer não é repetida, com ou sem a confirmação de e-mail", () => {
    expect(cadastroRepetido({ created_at: CRIADA, confirmation_sent_at: "2026-12-22T12:00:01.900Z" })).toBe(false);
    expect(cadastroRepetido({ created_at: CRIADA, email_confirmed_at: "2026-12-22T12:00:00.200Z" })).toBe(false);
  });

  it("a que já esperava o link é: o envio de agora é bem depois da criação", () => {
    expect(cadastroRepetido({ created_at: CRIADA, confirmation_sent_at: "2026-12-22T12:02:00Z" })).toBe(true);
    expect(cadastroRepetido({ created_at: CRIADA, email_confirmed_at: "2026-12-22T12:02:00Z" })).toBe(true);
  });

  // As versões 2.106.0 e 2.106.1 da biblioteca devolviam o cadastro que espera a confirmação sem a
  // conta: os avisos "já tem conta" e "vale a primeira senha" nunca apareciam.
  it("a biblioteca devolve a conta que ainda espera a confirmação", async () => {
    const resposta = { id: "u1", created_at: CRIADA, confirmation_sent_at: "2026-12-22T12:02:00Z", identities: [] };
    const { auth } = createClient("https://teste.supabase.co", "chave", {
      auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async () => Response.json(resposta) },
    });
    const { data } = await auth.signUp({ email: "ana@empresa.com.br", password: "uma-senha-boa" });
    expect(data.user?.identities).toEqual([]);
    expect(cadastroRepetido(data.user)).toBe(true);
  });

  it("sem as datas, não afirma nada", () => {
    expect(cadastroRepetido({ created_at: CRIADA })).toBe(false);
    expect(cadastroRepetido({ confirmation_sent_at: "2026-12-22T12:02:00Z" })).toBe(false);
    expect(cadastroRepetido(null)).toBe(false);
  });
});

describe("segundosParaReenviar", () => {
  it("lê os segundos da recusa por pressa", () => {
    expect(segundosParaReenviar({ message: "For security purposes, you can only request this after 37 seconds." })).toBe(37);
    expect(segundosParaReenviar("you can only request this after 1 second")).toBe(1);
  });

  it("sem número, ou com zero, devolve null", () => {
    expect(segundosParaReenviar({ message: "Email rate limit exceeded" })).toBeNull();
    expect(segundosParaReenviar("after 0 seconds")).toBeNull();
    expect(segundosParaReenviar(null)).toBeNull();
  });

  it("a espera padrão entre dois envios é de 60 segundos", () => {
    expect(ESPERA_REENVIO_S).toBe(60);
  });
});
