import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TELEMETRIA } from "../../servidor/telemetria.mjs";

/* A telemetria da Viver de IA fora do `src/lib/via.ts`: a linha que o servidor põe na página, a chamada do
   main.tsx, o momento de valor da ai-reply e o bloqueio nos testes no navegador. Este teste é só da Viver de
   IA: a edição do SUBIDO não mede, e o montador tira dela tudo o que cita o endereço da medição. */

const raiz = resolve(__dirname, "../..");
const texto = (arquivo: string) => readFileSync(resolve(raiz, arquivo), "utf8");

const NOME = "flow-crm";
const MOMENTOS = ["gravou:deals", "alterou:deals", "gravou:appointments", "mensagem_enviada", "ia_respondeu"];

/** A função do passo 7 do prompt, com o nome da solução: o envio leva só o nome do evento,
    a solução e o endereço do próprio backend, nunca dado de cliente. */
const VIA_VALOR_DO_BACKEND = `// Telemetria Viver de IA: momento de valor no backend. Nunca quebra a função.
function viaValor(nome: string): Promise<void> {
  try {
    const envio = fetch('https://qrcizipfdygtvxivyqin.supabase.co/functions/v1/coletar', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        v: 1,
        sdk: 'edge',
        k: 'flow-crm',
        i: Deno.env.get('SUPABASE_URL'),
        sat: Date.now(),
        ctx: { srv: true, vl: [nome] },
        e: [{ t: 'custom', ts: Date.now(), n: nome }],
      }),
      signal: AbortSignal.timeout(3000),
    }).then((r) => r.body?.cancel(), () => undefined).then(() => undefined, () => undefined);
    const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
    if (rt) {
      rt.waitUntil(envio);
      return Promise.resolve();
    }
    return envio;
  } catch {
    return Promise.resolve();
  }
}
`;

/** Os atributos de uma tag, com `""` para os que não têm valor (como o `defer`). */
function atributos(tag: string): Record<string, string> {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? ""]));
}

const COLETOR = "https://qrcizipfdygtvxivyqin.supabase.co/functions/v1/coletar";
const linha = atributos(TELEMETRIA.match(/<script\b([^>]*)>/)?.[1] ?? "");

// Quando ela entra na página, e só na instalação com dono, está em entradaDoServidor.test.ts.
describe("telemetria: a linha da página", () => {
  it("é um script só, com defer", () => {
    expect(TELEMETRIA.match(/<script/g)).toHaveLength(1);
    expect(linha.src).toBe("https://qrcizipfdygtvxivyqin.supabase.co/functions/v1/via");
    expect("defer" in linha).toBe(true);
  });

  it("leva o nome da solução e exatamente os 5 momentos de valor, sem espaço", () => {
    expect(linha["data-solution"]).toBe(NOME);
    expect(linha["data-value"]).toBe(MOMENTOS.join(","));
    expect(linha["data-endpoint"]).toBe(COLETOR);
    // A instância vem do app (`informarBackend`), não da linha.
    expect(linha["data-instance"]).toBeUndefined();
  });
});

describe("telemetria: o src/main.tsx", () => {
  const main = texto("src/main.tsx");

  it("informa o backend uma vez, só na instalação com dono", () => {
    expect(main).toContain('import { informarBackend } from "./lib/via";');
    expect(main.match(/informarBackend\(\);/g)).toHaveLength(1);
    expect(main).toContain('if (CANAL === "via" && instalacao() === "normal") informarBackend();');
  });
});

describe("telemetria: os momentos que o código manda", () => {
  const ai = texto("supabase/functions/ai-reply/index.ts");
  const medicao = texto("supabase/functions/_shared/telemetria.ts");

  it("a função do passo 7 está em _shared/telemetria.ts sem tirar nem pôr, com o nome da solução e o coletor", () => {
    expect(medicao.replace("export function", "function")).toContain(VIA_VALOR_DO_BACKEND);
    expect(medicao).toContain("k: 'flow-crm',");
    expect(medicao).toContain(`fetch('${COLETOR}'`);
    expect(ai).toContain('import { viaValor } from "../_shared/telemetria.ts";');
  });

  it("a ai-reply conta ia_respondeu logo depois da entrega, só quando entregou e não é demonstração", () => {
    const entrega = ai.indexOf("const envio = reply ? await enviarNaConversa(");
    const chamada = ai.indexOf("if (envio?.ok && conversation.is_demo !== true) await viaValor('ia_respondeu');");
    expect(entrega).toBeGreaterThan(-1);
    expect(chamada).toBeGreaterThan(entrega);
    expect(ai.match(/await viaValor\(/g)).toHaveLength(1);
  });

  it("todo momento sem ':' da linha é mandado por alguém no código", () => {
    const codigo = [
      "src/hooks/useEnvios.ts",
      "src/hooks/useMessageTemplates.ts",
      "supabase/functions/ai-reply/index.ts",
    ].map(texto).join("\n");
    for (const m of MOMENTOS.filter((nome) => !nome.includes(":"))) {
      expect(codigo).toMatch(new RegExp(`viaValor\\(["']${m}["']\\)`));
    }
  });
});

describe("telemetria: os testes no navegador", () => {
  const config = texto("playwright.config.ts");

  it("o navegador dos e2e não resolve o endereço da telemetria, em todos os projetos", () => {
    expect(config).toContain('import { TELEMETRIA } from "./servidor/telemetria.mjs";');
    expect(config).toContain("args: MEDICAO ? [`--host-resolver-rules=MAP ${MEDICAO} ~NOTFOUND`] : []");
    // A mesma conta do arquivo: o endereço que não resolve é o da linha da página.
    expect(/https:\/\/([^/"]+)/.exec(TELEMETRIA)?.[1]).toBe(new URL(COLETOR).host);
    const useDeCima = config.slice(config.indexOf("use: {"), config.indexOf("projects:"));
    expect(useDeCima).toContain("launchOptions");
    // Nenhum projeto troca o launchOptions de cima.
    expect(config.match(/launchOptions/g)).toHaveLength(1);
  });
});
