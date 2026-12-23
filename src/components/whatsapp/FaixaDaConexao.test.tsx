import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContaDeCanal } from "@/hooks/useChannelAccounts";

const estado = vi.hoisted(() => ({ contas: undefined as unknown[] | undefined, admin: true, pedido: undefined as unknown }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isAdmin: estado.admin }) }));
vi.mock("@/hooks/useChannelAccounts", async (original) => ({
  ...(await original<typeof import("@/hooks/useChannelAccounts")>()),
  useChannelAccounts: (opcoes: unknown) => {
    estado.pedido = opcoes;
    return { data: estado.contas };
  },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { FaixaDaConexao } from "./FaixaDaConexao";

/** Acima das conversas, o número que parou de funcionar. */
const conta = (extra: Partial<ContaDeCanal> = {}) => ({
  id: "c1", label: "Comercial", detalhe: "5511987654321", channel: "whatsapp", provider: "evolution", estado: "desconectada",
  is_active: true, evolution_config_id: "e1", motivo: "O aparelho foi desconectado no WhatsApp do celular. Leia o QR Code de novo.", ...extra,
}) as ContaDeCanal;

function Onde() {
  const { pathname, search } = useLocation();
  return <output data-testid="onde">{pathname + search}</output>;
}
const montar = () => render(<MemoryRouter initialEntries={["/whatsapp"]}><FaixaDaConexao /><Onde /></MemoryRouter>);
const faixa = () => screen.queryByTestId("conversas-sem-conexao");

beforeEach(() => {
  estado.contas = [conta()];
  estado.admin = true;
});

describe("FaixaDaConexao", () => {
  it("o administrador vê qual número caiu, por quê, e o botão leva ao guia certo", () => {
    montar();
    expect(screen.getByRole("alert")).toHaveTextContent("Comercial está sem conexão");
    expect(faixa()).toHaveTextContent("O aparelho foi desconectado no WhatsApp do celular. Leia o QR Code de novo.");
    fireEvent.click(screen.getByRole("button", { name: "Reconectar" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/settings/canais?guia=evolution&instancia=e1");
  });

  it("quem atende não reconecta: sabe o que está acontecendo e a quem avisar", () => {
    estado.admin = false;
    montar();
    expect(faixa()).toHaveTextContent("As mensagens não chegam nem saem. Avise um administrador.");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("com mais de um número fora, diz todos e leva aos Canais", () => {
    estado.contas = [conta(), conta({ id: "c2", label: "", provider: "meta_official", motivo: "O acesso da Meta venceu." }), conta({ id: "c3", label: "Loja", estado: "conectada" })];
    montar();
    // Sem nome, o número aparece como a equipe lê.
    expect(screen.getByRole("alert")).toHaveTextContent("Comercial e (11) 98765-4321 estão sem conexão");
    expect(faixa()).toHaveTextContent("As mensagens não chegam nem saem.");
    fireEvent.click(screen.getByRole("button", { name: "Ver os canais" }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/settings/canais");
  });

  it.each([
    ["tudo conectado", [conta({ estado: "conectada" })]],
    ["o número desligado de propósito", [conta({ is_active: false, estado: "desligada" })]],
    // Quem ainda está conectando vê isso em Canais, e não como um número que caiu.
    ["o que ainda não terminou de conectar", [conta({ estado: "aguardando" })]],
    ["as contas ainda chegando", undefined],
  ])("não aparece com %s", (_caso, contas) => {
    estado.contas = contas;
    montar();
    expect(faixa()).toBeNull();
  });

  it("relê sozinha: quem deixa as Conversas abertas o dia todo também fica sabendo", () => {
    montar();
    expect(estado.pedido).toEqual({ relerACada: 5 * 60_000 });
  });
});
