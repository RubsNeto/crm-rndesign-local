// A tarefa "otimizacao" (supabase/functions/_shared/modelosDeIA.ts): o modelo
// forte de cada provedor e o tempo de espera de quem tem reserva atrás.
import { describe, expect, it } from "vitest";
import { PADRAO, limiteComReserva } from "../../../supabase/functions/_shared/modelosDeIA";

describe("tarefa otimizacao", () => {
  it("quem tem reserva atrás espera 90 s na otimização e 45 s no chat", () => {
    expect(limiteComReserva("otimizacao")).toBe(90_000);
    expect(limiteComReserva("chat")).toBe(45_000);
    expect(limiteComReserva("estruturado")).toBe(45_000);
  });

  it("os modelos padrão da otimização", () => {
    expect(PADRAO.anthropic.otimizacao).toBe("claude-sonnet-5-6");
    expect(PADRAO.gateway.otimizacao).toBe("google/gemini-3.8-flash");
    expect(PADRAO.gemini.otimizacao).toBe("gemini-3.8-flash");
    expect(PADRAO.openai.otimizacao).toBe("gpt-6.1-terra");
  });
});
