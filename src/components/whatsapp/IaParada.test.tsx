import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ ia: undefined as unknown, contas: undefined as unknown, empresa: undefined as unknown }));
vi.mock("@/hooks/useAIConfig", () => ({ useAIConfig: () => ({ data: estado.ia }) }));
vi.mock("@/hooks/useChannelAccounts", () => ({ useChannelAccounts: () => ({ data: estado.contas }) }));
vi.mock("@/hooks/useSetup", () => ({ useOrganization: () => ({ data: estado.empresa }) }));

import { IaParada } from "./IaParada";

const aviso = () => screen.queryByTestId("conversa-ia-parada");
beforeEach(() => {
  estado.ia = { is_active: true, working_hours: null };
  estado.contas = [{ id: "c1", ai_enabled: true }, { id: "c2", ai_enabled: false }];
  estado.empresa = { timezone: "America/Sao_Paulo" };
});

describe("IaParada", () => {
  it("com a IA atendendo, não há aviso", () => {
    render(<IaParada contaId="c1" />);
    expect(aviso()).toBeNull();
  });

  it("vale o número da conversa: a IA pode estar ligada num e desligada no outro", () => {
    render(<IaParada contaId="c2" />);
    expect(aviso()).toHaveTextContent("A IA está desligada neste número");
  });

  it("enquanto algo ainda está chegando, não afirma nada", () => {
    estado.contas = undefined;
    const { rerender } = render(<IaParada contaId="c2" />);
    expect(aviso()).toBeNull();
    estado.contas = [{ id: "c2", ai_enabled: false }];
    estado.empresa = undefined;
    rerender(<IaParada contaId="c2" />);
    expect(aviso()).toBeNull();
  });
});
