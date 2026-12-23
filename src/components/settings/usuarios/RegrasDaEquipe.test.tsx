import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { RegrasDaEquipe } from "./RegrasDaEquipe";
import { oQueVe, papelDe } from "./papeis";
import { naPrevia } from "@/lib/previa";
import { resumoDaCarteira } from "./carteira";

/** Usuários › Regras da equipe: o que cada vendedor vê e para onde vai o cliente novo. */

const { org, salvar } = vi.hoisted(() => ({
  org: { data: null as Record<string, unknown> | null, isLoading: false },
  salvar: { mutate: vi.fn(), isPending: false, variables: undefined as Record<string, unknown> | undefined },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useSetup", () => ({ useOrganization: () => org, useUpdateOrganization: () => salvar }));

beforeEach(() => {
  org.data = { carteira_dos_vendedores: "propria", distribuicao_leads: "fila" };
  salvar.mutate.mockReset();
  salvar.isPending = false;
  salvar.variables = undefined;
  vi.mocked(toast.error).mockClear();
});

const grupo = (nome: string) => screen.getByRole("radiogroup", { name: nome });
const marcada = (nome: string) => within(grupo(nome)).getByRole("radio", { checked: true });

describe("RegrasDaEquipe", () => {
  it("mostra as regras que valem hoje", () => {
    render(<RegrasDaEquipe />);
    expect(marcada("O que cada vendedor vê")).toHaveTextContent("Os clientes dele");
    expect(marcada("Cliente novo sem responsável")).toHaveTextContent("Espera na fila");
  });

  it("escolher grava na hora, só o que mudou", () => {
    render(<RegrasDaEquipe />);
    fireEvent.click(within(grupo("Cliente novo sem responsável")).getByRole("radio", { name: /em rodízio/ }));
    expect(salvar.mutate).toHaveBeenCalledWith({ distribuicao_leads: "rodizio" }, expect.anything());
    fireEvent.click(within(grupo("O que cada vendedor vê")).getByRole("radio", { name: /toda a empresa/ }));
    expect(salvar.mutate).toHaveBeenLastCalledWith({ carteira_dos_vendedores: "todos" }, expect.anything());
  });

  it("a escolha aparece marcada enquanto grava, e o erro do servidor vira aviso", () => {
    salvar.isPending = true;
    salvar.variables = { distribuicao_leads: "gestor" };
    render(<RegrasDaEquipe />);
    expect(marcada("Cliente novo sem responsável")).toHaveTextContent("O gerente distribui");
    fireEvent.click(within(grupo("Cliente novo sem responsável")).getByRole("radio", { name: /na fila/ }));
    salvar.mutate.mock.calls[0][1].onError(new Error("sem permissão"));
    expect(toast.error).toHaveBeenCalledWith("sem permissão");
  });

  it("com todo mundo vendo tudo, a opção do gerente não promete esconder", () => {
    org.data = { carteira_dos_vendedores: "todos", distribuicao_leads: "gestor" };
    render(<RegrasDaEquipe />);
    expect(marcada("Cliente novo sem responsável")).toHaveTextContent("Fica sem responsável até alguém escolher.");
  });
});

describe("papéis e o que cada um vê", () => {
  it("um papel por pessoa: administrador vale mais que a função, e membro sem função é vendedor", () => {
    expect(papelDe({ role: "admin", crm_role: "agente" })).toBe("admin");
    expect(papelDe({ role: "member", crm_role: "gerente" })).toBe("gerente");
    expect(papelDe({ role: "member", crm_role: "agente" })).toBe("vendedor");
    expect(papelDe({ role: null, crm_role: null })).toBe("vendedor");
  });

  it("o texto acompanha as regras da empresa", () => {
    const fila = { carteira: "propria", distribuicao: "fila" } as const;
    expect(oQueVe("vendedor", fila)).toBe("Vê os clientes dele e os que estão sem responsável.");
    expect(oQueVe("vendedor", { ...fila, distribuicao: "gestor" })).toBe("Vê só os clientes dele.");
    expect(oQueVe("gerente", { ...fila, distribuicao: "gestor" })).toContain("sem responsável");
    expect(oQueVe("vendedor", { ...fila, carteira: "todos" })).toBe("Vê os clientes de toda a empresa.");
  });

  it("o resumo da carteira só fala do que existe", () => {
    expect(resumoDaCarteira({ contatos: 1200, negocios: 1, conversas: 0, tarefas: 2 })).toBe("1.200 clientes, 1 negócio aberto e 2 tarefas");
    expect(resumoDaCarteira({ contatos: 0, negocios: 0 })).toBe("");
  });
});

describe("prévia do Lovable", () => {
  it("reconhece a prévia, não o endereço publicado nem o domínio próprio", () => {
    expect(naPrevia("id-preview--11111111-2222-4333-8444-555555555555.lovable.app")).toBe(true);
    expect(naPrevia("preview--meu-crm.lovable.app")).toBe(true);
    expect(naPrevia("11111111-2222-4333-8444-555555555555.lovableproject.com")).toBe(true);
    expect(naPrevia("meu-crm.lovable.app")).toBe(false);
    expect(naPrevia("crm.empresa.com.br")).toBe(false);
  });
});
