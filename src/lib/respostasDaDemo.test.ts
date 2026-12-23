import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizarAtalho } from "@/hooks/useQuickReplies";

/** O atalho é guardado sem a barra: com ela, digitar "/oi" na conversa não acharia a resposta. */
describe("respostas rápidas da demonstração", () => {
  it("os atalhos são gravados como a tela grava", () => {
    const fonte = readFileSync("supabase/functions/demo-data/index.ts", "utf8");
    const atalhos = [...fonte.matchAll(/shortcut: "([^"]+)"/g)].map((m) => m[1]);
    expect(atalhos.length).toBeGreaterThan(0);
    for (const atalho of atalhos) expect(normalizarAtalho(atalho)).toBe(atalho);
  });
});
