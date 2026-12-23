import { describe, expect, it } from "vitest";
import { detalheDaExecucao, situacaoDaExecucao } from "./historicoDaAutomacao";

type Execucao = Parameters<typeof situacaoDaExecucao>[0];
const execucao = (status: string, result: unknown = null, error_msg: string | null = null) =>
  ({ status, result, error_msg }) as Execucao;

describe("a situação de cada execução no histórico", () => {
  it.each([
    ["queued", null, "Na fila"],
    ["processing", null, "Na fila"],
    ["ok", { actions: [{ type: "send_email", ok: true }] }, "Sucesso"],
    ["ok", { skipped: "conditions" }, "Pulada"],
    ["ok", { skipped: "actions", actions: [] }, "Pulada"],
    ["success", null, "Sucesso"],
    ["error", { actions: [] }, "Erro"],
    ["outro que apareça um dia", null, "Erro"],
  ])("%s com %j: %s", (status, result, rotulo) => {
    expect(situacaoDaExecucao(execucao(status, result)).rotulo).toBe(rotulo);
  });
});

describe("o detalhe da execução", () => {
  it("diz por que pulou", () => {
    expect(detalheDaExecucao(execucao("ok", { skipped: "conditions" }))).toBe("As condições não bateram.");
    expect(detalheDaExecucao(execucao("ok", { skipped: "inactive" }))).toBe("A automação estava desligada.");
  });

  it("cada ação com o nome do construtor, nunca o nome técnico", () => {
    const result = {
      actions: [
        { type: "send_email", ok: false, msg: "o contato não tem e-mail" },
        { type: "create_activity", ok: true },
        { type: "move_deal", ok: true, pulada: true, msg: "esta automação já moveu este negócio há menos de 10 minutos" },
      ],
    };
    expect(detalheDaExecucao(execucao("error", result, "send_email: o contato não tem e-mail"))).toBe(
      "Enviar e-mail: o contato não tem e-mail. Mover negócio de etapa: esta automação já moveu este negócio há menos de 10 minutos.",
    );
  });

  it("a frase que já vem com ponto não ganha outro", () => {
    expect(detalheDaExecucao(execucao("error", { actions: [{ type: "send_email", msg: "O serviço de e-mail não respondeu." }] })))
      .toBe("Enviar e-mail: O serviço de e-mail não respondeu.");
  });

  it("sem ação registrada, o erro da execução inteira; sem nada a dizer, vazio", () => {
    expect(detalheDaExecucao(execucao("error", null, "A execução parou no meio por um erro inesperado."))).toBe("A execução parou no meio por um erro inesperado.");
    expect(detalheDaExecucao(execucao("ok", { actions: [{ type: "send_email", ok: true }] }))).toBe("");
  });
});
