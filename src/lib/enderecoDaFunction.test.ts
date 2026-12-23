// O endereço que a tela mostra para colar em outro sistema tem de responder a quem não é navegador.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { enderecoDaFunction, enderecoDoServidor } from "./enderecoDaFunction";

const REF = "abcdefghijklmnopqrst";
const NOVO = "https://c--0b1c2d3e-prod.lovable.cloud";

afterEach(() => vi.unstubAllEnvs());

describe("endereço das functions", () => {
  it("no projeto novo do Lovable, usa o endereço direto, que a Meta e o n8n conseguem chamar", () => {
    expect(enderecoDoServidor(NOVO, REF)).toBe(`https://${REF}.supabase.co`);
    expect(enderecoDoServidor(`${NOVO}/`, REF)).toBe(`https://${REF}.supabase.co`);
  });

  it("nos outros, o endereço do projeto fica como está", () => {
    expect(enderecoDoServidor(`https://${REF}.supabase.co/`, REF)).toBe(`https://${REF}.supabase.co`);
    expect(enderecoDoServidor("http://127.0.0.1:54321", "local")).toBe("http://127.0.0.1:54321");
    expect(enderecoDoServidor("https://banco.empresa.com", REF)).toBe("https://banco.empresa.com");
  });

  it("sem o identificador do projeto não inventa endereço", () => {
    expect(enderecoDoServidor(NOVO, "")).toBe(NOVO);
    expect(enderecoDoServidor(NOVO, "x.exemplo.com/")).toBe(NOVO);
    expect(enderecoDoServidor("", REF)).toBe("");
  });

  it("monta o caminho da function", () => {
    vi.stubEnv("VITE_SUPABASE_URL", NOVO);
    vi.stubEnv("VITE_SUPABASE_PROJECT_ID", REF);
    expect(enderecoDaFunction("meta-webhook")).toBe(`https://${REF}.supabase.co/functions/v1/meta-webhook`);
  });

  // Uma tela nova que monte o endereço direto da variável quebraria só na cópia do aluno.
  it("nenhuma tela monta o endereço de uma function direto da variável de ambiente", () => {
    const arquivos = (pasta: string): string[] =>
      readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? arquivos(join(pasta, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(pasta, e.name)] : []);
    const raiz = join(process.cwd(), "src");
    // Estes falam com o banco e com o login do próprio projeto, sem mostrar endereço a ninguém.
    const LEEM = ["components/auth/confirmacao.ts", "contexts/AuthContext.tsx", "integrations/supabase/client.ts", "lib/enderecoDaFunction.ts", "vite-env.d.ts"].map((a) => join(raiz, a));
    expect(arquivos(raiz).filter((a) => !LEEM.includes(a) && readFileSync(a, "utf8").includes("VITE_SUPABASE_URL"))).toEqual([]);
  });
});
