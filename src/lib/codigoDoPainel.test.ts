// O código que a pessoa cola no My Dashboard, lido com as regras dele (src/lib/connectors/subido.server.ts, lá).
import { afterEach, describe, expect, it, vi } from "vitest";
import { codigoDoPainel } from "./codigoDoPainel";

const FEED_DO_PAINEL = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/functions\/v1\/subido-feed$/;
const CHAVE = `feed_${"a1b2c3".repeat(8)}`;

function lerNoPainel(codigo: string): { u: string; k: string } {
  const m = /^subido1\.([A-Za-z0-9_-]+)$/.exec(codigo);
  if (!m) throw new Error("o My Dashboard recusaria este código");
  return JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")));
}

afterEach(() => vi.unstubAllEnvs());

describe("o código do My Dashboard", () => {
  it("leva o endereço de leitura e a chave, no formato que ele aceita", () => {
    const u = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/subido-feed";
    expect(lerNoPainel(codigoDoPainel(CHAVE, u))).toEqual({ u, k: CHAVE });
  });

  // Na cópia nova do Lovable a variável traz o endereço do Lovable, que o painel recusa.
  it("na cópia nova, usa o endereço direto do projeto", () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://c--0b1c2d3e-prod.lovable.cloud");
    vi.stubEnv("VITE_SUPABASE_PROJECT_ID", "abcdefghijklmnopqrst");
    expect(lerNoPainel(codigoDoPainel(CHAVE)).u).toMatch(FEED_DO_PAINEL);
  });
});
