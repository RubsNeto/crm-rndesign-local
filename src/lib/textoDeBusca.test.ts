import { describe, expect, it } from "vitest";
import { textoDeBusca } from "./textoDeBusca";

describe("textoDeBusca", () => {
  it("tira o acento e a diferença de maiúscula", () => {
    expect(textoDeBusca("São João")).toBe("sao joao");
    expect(textoDeBusca("CERÂMICA, Saúde e Ação")).toBe("ceramica, saude e acao");
  });

  it("o resto do texto fica como está", () => {
    expect(textoDeBusca("acme.com.br (11) 3333-4444")).toBe("acme.com.br (11) 3333-4444");
  });
});
