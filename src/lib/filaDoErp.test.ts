import { describe, expect, it } from "vitest";
import { MAX_TENTATIVAS, chegouAVez, depoisDaFalha, tentativasFeitas } from "../../supabase/functions/_shared/filaDoErp.ts";

const CRIADO = "2026-12-22T10:00:00.123456+00:00";
const envio = (error_msg: string | null) => ({ created_at: CRIADO, error_msg });
const depoisDe = (minutos: number) => Date.parse(CRIADO) + minutos * 60_000;

describe("a fila de envio ao ERP (INT-5)", () => {
  it("o evento novo sai na hora", () => {
    expect(chegouAVez(envio(null), depoisDe(0))).toBe(true);
  });

  // As mesmas esperas dos webhooks de saída, somadas desde a criação do evento.
  it.each([
    [1, 1], [2, 6], [3, 36], [4, 156], [5, 876],
  ])("depois de %i falhas, a próxima é %i minutos depois de o evento nascer", (feitas, minutos) => {
    const falhou = envio(`Tentativa ${feitas} de ${MAX_TENTATIVAS}: HTTP 500`);
    expect(chegouAVez(falhou, depoisDe(minutos - 0.1))).toBe(false);
    expect(chegouAVez(falhou, depoisDe(minutos))).toBe(true);
  });

  it("cada falha volta para a fila com a conta, e a sexta encerra", () => {
    let linha: { status?: string; error_msg: string | null } = envio(null);
    for (let n = 1; n < MAX_TENTATIVAS; n++) {
      linha = depoisDaFalha(envio(linha.error_msg), "HTTP 500", false);
      expect(linha).toEqual({ status: "pending", error_msg: `Tentativa ${n} de 6: HTTP 500` });
    }
    expect(depoisDaFalha(envio(linha.error_msg), "HTTP 500", false)).toEqual({ status: "failed", error_msg: "Tentativa 6 de 6: HTTP 500" });
  });

  it("quando repetir não adianta, para na primeira, só com o motivo", () => {
    expect(depoisDaFalha(envio(null), "Destino recusado.", true)).toEqual({ status: "failed", error_msg: "Destino recusado." });
  });

  it("um texto que não é da fila não conta como tentativa", () => {
    expect(tentativasFeitas("integração inativa ou sem URL")).toBe(0);
  });
});
