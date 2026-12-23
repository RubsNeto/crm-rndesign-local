import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AutomationsTab from "./AutomationsTab";

/** Regras e Cadências num seletor à vista, com o `?secao=` de hoje (links antigos, Biblioteca e Ajuda). */
const { marca, dados } = vi.hoisted(() => ({
  // A parte mostra se a tela pediu para ela não repetir o aviso de vazio.
  marca: (nome: string) => () => ({
    default: ({ semAvisoDeVazio }: { semAvisoDeVazio?: boolean }) => (
      <div data-testid={`parte-${nome}`} data-sem-aviso={semAvisoDeVazio ? "" : undefined} />
    ),
  }),
  dados: { sequencias: undefined as unknown[] | undefined, etapas: undefined as unknown[] | undefined },
}));
vi.mock("@/components/settings/AutomationsSettings", marca("regras"));
vi.mock("@/components/settings/SequencesSettings", marca("sequencias"));
vi.mock("@/components/settings/FollowupSettings", marca("followup"));
vi.mock("@/hooks/useEmailSequences", () => ({ useEmailSequences: () => ({ data: dados.sequencias }) }));
vi.mock("@/hooks/useFollowup", () => ({ useFollowupSteps: () => ({ data: dados.etapas }) }));

beforeEach(() => {
  dados.sequencias = [{ id: "s1" }];
  dados.etapas = [{ id: "e1" }];
});

function Onde() {
  const { pathname, search } = useLocation();
  return <p data-testid="onde">{pathname + search}</p>;
}

function abrir(endereco: string) {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <AutomationsTab />
      <Onde />
    </MemoryRouter>,
  );
}

const opcao = (nome: string) => screen.getByRole("radio", { name: nome });

describe("Configurações > Automações: as partes", () => {
  it("Regras e Cadências num seletor à vista, com o testid de hoje em cada opção, sem abas", () => {
    abrir("/settings/automations");
    expect(screen.getByRole("radiogroup", { name: "Parte das automações" })).toBeInTheDocument();
    expect(screen.getAllByTestId("automations-section").map((t) => t.textContent)).toEqual(["Regras", "Cadências"]);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(opcao("Regras")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("parte-regras")).toBeInTheDocument();
    expect(screen.queryByTestId("parte-followup")).not.toBeInTheDocument();
  });

  it("?secao=cadencias abre em Cadências, com as sequências e o follow-up", () => {
    abrir("/settings/automations?secao=cadencias");
    expect(opcao("Cadências")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("parte-sequencias")).toBeInTheDocument();
    expect(screen.getByTestId("parte-followup")).toBeInTheDocument();
    expect(screen.queryByTestId("parte-regras")).not.toBeInTheDocument();
  });

  it("escolher a parte põe o ?secao= no endereço, sem perder o resto", async () => {
    abrir("/settings/automations?x=1");
    await act(async () => {
      fireEvent.click(opcao("Cadências"));
    });
    expect(screen.getByTestId("onde").textContent).toBe("/settings/automations?x=1&secao=cadencias");
    expect(screen.getByTestId("parte-followup")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(opcao("Regras"));
    });
    expect(screen.getByTestId("onde").textContent).toBe("/settings/automations?x=1&secao=regras");
    expect(screen.getByTestId("parte-regras")).toBeInTheDocument();
  });

  it("um ?secao= que não existe (o funil antigo) cai em Regras", () => {
    abrir("/settings/automations?secao=funil");
    expect(opcao("Regras")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("parte-regras")).toBeInTheDocument();
  });
});

describe("Cadências sem dados: um aviso só", () => {
  it("sem sequência nem etapa, um estado vazio em cima, com a ação, e as listas não repetem o aviso", () => {
    dados.sequencias = [];
    dados.etapas = [];
    abrir("/settings/automations?secao=cadencias");
    expect(screen.getAllByTestId("cadencias-vazio")).toHaveLength(1);
    expect(screen.getByText("Nenhuma cadência ainda")).toBeInTheDocument();
    expect(screen.getByTestId("link-biblioteca")).toHaveAttribute("href", "/settings/library");
    expect(screen.getByTestId("parte-sequencias")).toHaveAttribute("data-sem-aviso");
    expect(screen.getByTestId("parte-followup")).toHaveAttribute("data-sem-aviso");
  });

  it("com uma sequência ou uma etapa, cada lista fala por si e não há o vazio de cima", () => {
    dados.sequencias = [{ id: "s1" }];
    dados.etapas = [];
    abrir("/settings/automations?secao=cadencias");
    expect(screen.queryByTestId("cadencias-vazio")).not.toBeInTheDocument();
    expect(screen.getByTestId("parte-sequencias")).not.toHaveAttribute("data-sem-aviso");
    expect(screen.getByTestId("parte-followup")).not.toHaveAttribute("data-sem-aviso");
  });

  it("enquanto carrega, não diz que está vazio", () => {
    dados.sequencias = undefined;
    dados.etapas = [];
    abrir("/settings/automations?secao=cadencias");
    expect(screen.queryByTestId("cadencias-vazio")).not.toBeInTheDocument();
  });
});
