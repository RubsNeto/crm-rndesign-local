import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { toast } from "sonner";
import type { Company } from "@/hooks/useCompanies";
import type { Salvo } from "@/hooks/useResultadoNaLista";
import CompaniesPage from "./CompaniesPage";

/**
 * A tela de Empresas: cabeçalho, busca, vazio e o resultado depois de salvar (destaca a
 * linha que aparece; avisa só quando a busca a esconde). A tabela é a de verdade; os
 * dados, a janela e as gavetas são de mentira.
 */

const { estado, janela } = vi.hoisted(() => ({
  estado: { data: undefined as Company[] | undefined, dataUpdatedAt: 0, isLoading: false },
  janela: { props: null as null | { open: boolean; company?: Company | null; aoSalvar?: (s: Salvo) => void } },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/companies/CompanyDrawer", () => ({
  CompanyDrawer: (p: { companyId: string | null; onOpenChange: (aberta: boolean) => void }) => (
    <div data-testid="gaveta" data-empresa={p.companyId ?? ""}>
      <button type="button" onClick={() => p.onOpenChange(false)}>Fechar a gaveta</button>
    </div>
  ),
}));
vi.mock("@/components/contacts/ContactDrawer", () => ({ ContactDrawer: () => null }));
vi.mock("@/components/contacts/ContactFormDialog", () => ({ ContactFormDialog: () => null }));
vi.mock("@/components/companies/CompanyFormDialog", () => ({
  CompanyFormDialog: (p: { open: boolean; company?: Company | null; aoSalvar?: (s: Salvo) => void }) => {
    janela.props = p;
    return <div data-testid="janela" data-aberta={String(p.open)} data-empresa={p.company?.id ?? ""} />;
  },
}));
vi.mock("@/hooks/useCompanies", () => ({
  useCompanies: () => ({ data: estado.data, isLoading: estado.isLoading, error: null, dataUpdatedAt: estado.dataUpdatedAt }),
  useDeleteCompany: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/useOrgMembers", () => ({ useOrgMemberNames: () => new Map() }));

const empresa = (id: string, name: string, extra: Partial<Company> = {}) =>
  ({ id, name, domain: null, industry: null, size: null, owner_id: null, website: null, ...extra }) as Company;

const ACME = empresa("c1", "Acme", { domain: "acme.com.br" });
const BETA = empresa("c2", "Beta", { industry: "Saúde" });

beforeEach(() => {
  estado.data = [ACME, BETA];
  estado.dataUpdatedAt = 100;
  estado.isLoading = false;
  janela.props = null;
  vi.mocked(toast.success).mockClear();
});

function OndeEstou() {
  return <p data-testid="onde">{useLocation().search}</p>;
}
const tela = (url = "/companies") => (
  <MemoryRouter initialEntries={[url]}>
    <CompaniesPage />
    <OndeEstou />
  </MemoryRouter>
);

const busca = () => screen.getByRole("textbox", { name: "Buscar empresas" });
const nomesNaLista = () => screen.queryAllByTestId("company-row").map((l) => within(l).getAllByRole("button")[0].textContent);

/** Salva pela janela e a consulta recarrega depois do `desde`, com a lista nova. */
function salvarERecarregar(salvo: Salvo, lista: Company[], rerender: () => void) {
  act(() => janela.props!.aoSalvar!(salvo));
  estado.data = lista;
  estado.dataUpdatedAt = salvo.desde + 1;
  act(() => rerender());
}

describe("CompaniesPage: cabeçalho e busca", () => {
  it("título, contagem no resumo e 'Nova empresa' que abre a janela", () => {
    render(tela());
    expect(screen.getByRole("heading", { level: 1, name: "Empresas" })).toBeInTheDocument();
    expect(screen.getByText("2 empresas")).toBeInTheDocument();

    const nova = screen.getByTestId("company-new");
    expect(nova).toHaveTextContent("Nova empresa");
    fireEvent.click(nova);
    expect(screen.getByTestId("janela")).toHaveAttribute("data-aberta", "true");
    expect(screen.getByTestId("janela")).toHaveAttribute("data-empresa", "");
  });

  it("uma empresa só: '1 empresa'", () => {
    estado.data = [ACME];
    render(tela());
    expect(screen.getByText("1 empresa")).toBeInTheDocument();
  });

  it("a busca procura no nome, no domínio e no setor, e o '/' leva até ela", () => {
    render(tela());
    expect(busca()).toHaveAttribute("placeholder", "Nome, domínio ou setor");
    expect(busca()).toHaveAttribute("data-testid", "company-search");
    fireEvent.keyDown(document.body, { key: "/" });
    expect(busca()).toHaveFocus();

    fireEvent.change(busca(), { target: { value: "acme.com" } });
    expect(nomesNaLista()).toEqual(["Acmeacme.com.br"]);
    fireEvent.change(busca(), { target: { value: "saúde" } });
    expect(nomesNaLista()).toEqual(["Beta"]);
  });

  it("a busca não depende do acento, de um lado nem do outro (VEN-17)", () => {
    estado.data = [ACME, BETA, empresa("c3", "Acai do Joao")];
    render(tela());
    fireEvent.change(busca(), { target: { value: "saude" } });
    expect(nomesNaLista()).toEqual(["Beta"]);
    fireEvent.change(busca(), { target: { value: "açaí do joão" } });
    expect(nomesNaLista()).toEqual(["Acai do Joao"]);
  });

  it("clicar na linha abre a gaveta da empresa, e o endereço guarda qual é", () => {
    render(tela());
    fireEvent.click(screen.getByRole("button", { name: "Beta" }));
    expect(screen.getByTestId("gaveta")).toHaveAttribute("data-empresa", "c2");
    expect(screen.getByTestId("onde")).toHaveTextContent("?empresa=c2");
  });

  it("o link com a empresa (o vínculo de uma tarefa) abre direto nela; fechar tira do endereço", () => {
    render(tela("/companies?empresa=c1"));
    expect(screen.getByTestId("gaveta")).toHaveAttribute("data-empresa", "c1");
    fireEvent.click(screen.getByRole("button", { name: "Fechar a gaveta" }));
    expect(screen.getByTestId("gaveta")).toHaveAttribute("data-empresa", "");
    expect(screen.getByTestId("onde")).toBeEmptyDOMElement();
  });
});

describe("CompaniesPage: vazio", () => {
  it("sem empresas: o que falta, por que importa e o botão de criar", () => {
    estado.data = [];
    render(tela());
    expect(screen.getByRole("heading", { name: "Nenhuma empresa ainda" })).toBeInTheDocument();
    expect(screen.getByText(/Empresas juntam contatos e negócios/)).toBeInTheDocument();
    const botoes = screen.getAllByRole("button", { name: "Nova empresa" });
    expect(botoes).toHaveLength(2);
    fireEvent.click(botoes[1]);
    expect(screen.getByTestId("janela")).toHaveAttribute("data-aberta", "true");
  });

  it("busca sem resultado: diz o filtro e 'Limpar filtros' volta a lista", () => {
    render(tela());
    fireEvent.change(busca(), { target: { value: "zzz" } });
    expect(screen.getByRole("heading", { name: "Nenhuma empresa com esta busca" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nova empresa" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(busca()).toHaveValue("");
    expect(screen.getAllByTestId("company-row")).toHaveLength(2);
  });
});

describe("CompaniesPage: depois de salvar", () => {
  it("a página passa o aoSalvar para a janela", () => {
    render(tela());
    expect(janela.props?.aoSalvar).toBeTypeOf("function");
  });

  it("criada e à vista: a linha brilha, sem aviso", () => {
    const { rerender } = render(tela());
    const nova = empresa("c3", "Gama");
    salvarERecarregar({ id: "c3", criado: true, desde: 200 }, [ACME, BETA, nova], () => rerender(tela()));

    const linha = screen.getAllByTestId("company-row").find((l) => l.textContent?.includes("Gama"))!;
    expect(linha.className).toMatch(/linhaDestaque/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("espera a lista recarregar: com os dados de antes, não decide", () => {
    const { rerender } = render(tela());
    act(() => janela.props!.aoSalvar!({ id: "c3", criado: true, desde: 200 }));
    act(() => rerender(tela()));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("criada e escondida pela busca: avisa", () => {
    const { rerender } = render(tela());
    fireEvent.change(busca(), { target: { value: "acme" } });
    salvarERecarregar({ id: "c3", criado: true, desde: 200 }, [ACME, BETA, empresa("c3", "Gama")], () =>
      rerender(tela()),
    );
    expect(toast.success).toHaveBeenCalledWith("Empresa criada. Ela não aparece com o filtro de agora.");
  });

  it("editada e fora da busca: avisa que saiu do filtro", () => {
    const { rerender } = render(tela());
    fireEvent.change(busca(), { target: { value: "acme" } });
    salvarERecarregar({ id: "c1", criado: false, desde: 200 }, [{ ...ACME, name: "Zeta", domain: null }, BETA], () =>
      rerender(tela()),
    );
    expect(toast.success).toHaveBeenCalledWith("Empresa salva. Ela saiu do filtro de agora.");
  });

  it("salva mas fora da lista carregada: o aviso curto", () => {
    const { rerender } = render(tela());
    salvarERecarregar({ id: "c9", criado: true, desde: 200 }, [ACME, BETA], () => rerender(tela()));
    expect(toast.success).toHaveBeenCalledWith("Empresa criada.");
  });
});
