// O sino e o link do e-mail levam ao mesmo lugar (_shared/rotaDoAviso.ts).
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { rotaDoAviso } from "../../supabase/functions/_shared/rotaDoAviso";

const raiz = resolve(__dirname, "../..");

describe("rotaDoAviso", () => {
  it.each([
    ["deal", "/deals/a1"],
    ["contact", "/contacts/a1"],
    ["activity", "/tasks"],
    ["appointment", "/agenda"],
    // O sino não abria a conversa, e o link do e-mail abria a caixa de e-mail.
    ["conversation", "/whatsapp?conversa=a1"],
    ["whatsapp_conversation", "/whatsapp?conversa=a1"],
    ["channel_account", "/settings/canais"],
    ["campaign", "/settings/campaigns?campanha=a1"],
  ])("%s abre %s", (tipo, rota) => {
    expect(rotaDoAviso(tipo, "a1")).toBe(rota);
  });
  it("sem o id, ou com um tipo que não tem tela, não leva a lugar nenhum", () => {
    expect([rotaDoAviso("deal", null), rotaDoAviso("custom", "a1"), rotaDoAviso(null, "a1")]).toEqual([null, null, null]);
  });
  it("id estranho não muda o endereço", () => {
    expect(rotaDoAviso("contact", "../x?y=1")).toBe("/contacts/..%2Fx%3Fy%3D1");
  });

  it("toda rota existe no app", () => {
    const app = readFileSync(resolve(raiz, "src/App.tsx"), "utf8");
    const catalogo = readFileSync(resolve(raiz, "src/components/settings/catalogo.ts"), "utf8");
    for (const tipo of ["deal", "contact", "company", "product", "activity", "appointment", "conversation", "channel_account", "campaign", "import", "ferramenta_da_empresa"]) {
      const [, primeira, segunda] = rotaDoAviso(tipo, "a1")!.split("?")[0].split("/");
      if (primeira === "settings") expect(catalogo, tipo).toContain(`"${segunda}"`);
      else expect(app, tipo).toMatch(new RegExp(`path="/?${primeira}[/"]`));
    }
  });

  // Aviso novo com um tipo que não está aqui nasceria sem link, e ninguém notaria.
  it("cobre todos os tipos que as functions gravam", () => {
    const functions = resolve(raiz, "supabase/functions");
    const fontes = readdirSync(functions, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts"));
    const tipos = new Set(fontes.flatMap((f) => [...readFileSync(resolve(functions, f), "utf8").matchAll(/p_entity_type: "(\w+)"/g)].map((m) => m[1])));
    expect(tipos.size).toBeGreaterThan(2);
    for (const tipo of tipos) expect(rotaDoAviso(tipo, "a1"), tipo).not.toBeNull();
  });
});
