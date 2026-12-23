import { describe, expect, it } from "vitest";
import { voltaDoEmail } from "./previa";

const PROJETO = "11111111-2222-4333-8444-555555555555";

describe("voltaDoEmail", () => {
  it("de dentro do editor, volta para a prévia, que segue no ar com o editor fechado", () => {
    expect(voltaDoEmail("/auth/reset-password", `https://${PROJETO}.lovableproject.com`))
      .toBe(`https://id-preview--${PROJETO}.lovable.app/auth/reset-password`);
  });

  it.each([
    `https://id-preview--${PROJETO}.lovable.app`,
    "https://meu-crm.lovable.app",
    "https://crm.empresa.com.br",
    "http://localhost:8080",
    `https://${PROJETO}.lovableproject.com.outro.com`,
  ])("nos outros endereços, volta para onde a pessoa está: %s", (origem) => {
    expect(voltaDoEmail("/", origem)).toBe(`${origem}/`);
  });
});
