import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { CONSULTA_DO_CELULAR } from "@/components/via";
import type { Contact } from "@/hooks/useContacts";
import type { FiltroDeContatos } from "@/hooks/useListaDeContatos";
import type { Salvo } from "@/hooks/useResultadoNaLista";
import { parseCsv } from "@/lib/csv";
import { entrarComo } from "@/test/alcanceDeTeste";
import { porNaEquipe } from "@/test/equipeDeTeste";
import ContactsPage from "./ContactsPage";

const { banco, janela, csv, servidor } = vi.hoisted(() => {
  const banco = { contatos: [] as Contact[], versao: 1, naTela: Infinity };
  const doResponsavel = (responsavel: string | null) => (c: Contact) =>
    responsavel === null || (responsavel === "sem" ? !c.owner_id : c.owner_id === responsavel);
  return {
    banco,
    janela: {
      aoSalvar: null as null | ((s: Salvo) => void), aberta: false, passar: null as null | FiltroDeContatos,
      marcados: undefined as readonly string[] | undefined, aoPassar: undefined as undefined | (() => void),
    },
    csv: { baixar: vi.fn() },
    /** O que o banco faz: busca, filtra e ordena a base inteira. A tela só mostra. */
    servidor: {
      lista: vi.fn((f: FiltroDeContatos): Contact[] => {
        const achados = banco.contatos.filter((c) =>
          (!f.status || c.status === f.status) && doResponsavel(f.responsavel)(c) &&
          [c.first_name, c.email, c.company?.name].join(" ").toLowerCase().includes(f.busca.toLowerCase()));
        return f.ordem === "pontuacao"
          ? [...achados].sort((a, b) => b.lead_score - a.lead_score || a.first_name.localeCompare(b.first_name))
          : achados;
      }),
      contagem: (responsavel: string | null) => {
        const dele = banco.contatos.filter(doResponsavel(responsavel));
        const de = (s: Contact["status"]) => dele.filter((c) => c.status === s).length;
        return { lead: de("lead"), prospect: de("prospect"), customer: de("customer"), churned: de("churned"), total: dele.length };
      },
      lerTudo: vi.fn(),
      lerIds: vi.fn(),
      excluirVarios: vi.fn(),
      pedirMais: vi.fn(),
    },
  };
});

vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));
vi.mock("@/hooks/useTextoComPausa", () => ({ useTextoComPausa: (texto: string) => texto }));
vi.mock("@/hooks/useListaDeContatos", async (original) => ({
  ...(await original<typeof import("@/hooks/useListaDeContatos")>()),
  useListaDeContatos: (filtro: FiltroDeContatos) => {
    const todos = servidor.lista(filtro);
    return {
      contatos: todos.slice(0, banco.naTela), hasNextPage: todos.length > banco.naTela, fetchNextPage: servidor.pedirMais,
      isLoading: false, error: null, dataUpdatedAt: banco.versao, isPlaceholderData: false,
      isFetchingNextPage: false, isFetchNextPageError: false,
    };
  },
  useContagemDeContatos: (responsavel: string | null) => ({ data: servidor.contagem(responsavel) }),
  lerListaInteira: servidor.lerTudo,
  lerIdsDaLista: servidor.lerIds,
}));
vi.mock("@/hooks/useTags", () => ({ useTags: () => ({ data: [] }) }));
vi.mock("@/hooks/useContatosEmLote", () => ({
  useMarcarComTag: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTirarTag: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useExcluirContatos: () => ({ mutateAsync: servidor.excluirVarios, isPending: false }),
}));
vi.mock("@/components/contacts/PassarClientes", () => ({
  PassarClientes: (p: { aberto: boolean; filtro: FiltroDeContatos; marcados?: readonly string[]; aoPassar?: () => void }) => {
    janela.passar = p.aberto ? p.filtro : null;
    janela.marcados = p.marcados;
    janela.aoPassar = p.aoPassar;
    return null;
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/hooks/useContacts", async (original) => ({
  ...(await original<typeof import("@/hooks/useContacts")>()),
  useDeleteContact: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/components/contacts/ContactFormDialog", () => ({
  ContactFormDialog: (p: { open: boolean; aoSalvar?: (s: Salvo) => void }) => {
    janela.aoSalvar = p.aoSalvar ?? null;
    janela.aberta = p.open;
    return p.open ? <div data-testid="janela-contato" /> : null;
  },
}));
vi.mock("@/components/contacts/ContactDrawer", () => ({ ContactDrawer: () => null }));
vi.mock("@/components/contacts/ContactImportDialog", () => ({ ContactImportDialog: () => null }));
vi.mock("@/components/contacts/DuplicatesDialog", () => ({ DuplicatesDialog: () => null }));
vi.mock("@/components/contacts/GroupsPanel", () => ({
  GroupsPanel: (p: { novoAberto: boolean }) => (
    <div data-testid="painel-grupos">{p.novoAberto ? "janela do grupo novo" : null}</div>
  ),
}));
vi.mock("@/components/contacts/TagsPanel", () => ({ TagsPanel: () => <div data-testid="painel-tags" /> }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/lib/csv", async (original) => ({
  ...(await original<typeof import("@/lib/csv")>()),
  downloadCsv: csv.baixar,
}));

const contato = (id: string, first_name: string, status: Contact["status"], parcial: Partial<Contact> = {}): Contact =>
  ({
    id, first_name, last_name: null, email: `${first_name.toLowerCase()}@x.com`, phone: null, whatsapp_phone: null,
    title: null, status, company_id: null, company: null, source: null, lead_score: 10, owner_id: null,
    created_at: "2026-11-12T15:00:00Z", contact_tags: [], ...parcial,
  }) as Contact;

const RUI = { id: "u1", full_name: "Rui" };

const ANA = contato("c1", "Ana", "lead", { company: { id: "e1", name: "Acme" } });
const BIA = contato("c2", "Bia", "lead", { source: "capture_form" });
const CAIO = contato("c3", "Caio", "customer");

function abrirEm(url = "/contacts") {
  const router = createMemoryRouter([{ path: "/contacts", element: <ContactsPage /> }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  const vista = () => new URLSearchParams(router.state.location.search).get("vista");
  const ordemNaUrl = () => new URLSearchParams(router.state.location.search).get("ordem");
  const endereco = () => decodeURIComponent(router.state.location.search);
  return { router, vista, ordemNaUrl, endereco };
}

const nomes = () => screen.queryAllByTestId("contact-row").map((r) => r.getAttribute("data-contact-name"));
const titulo = () => screen.getByRole("heading", { level: 1 });
const busca = () => screen.getByRole("textbox", { name: "Buscar contatos" });
const status = (nome: RegExp) => screen.getByRole("radio", { name: nome });

function abrirMenu() {
  fireEvent.keyDown(screen.getByTestId("contacts-mais"), { key: "Enter" });
}

beforeEach(() => {
  banco.contatos = [ANA, BIA, CAIO];
  banco.versao = 1;
  banco.naTela = Infinity;
  porNaEquipe(RUI);
  entrarComo("admin");
  janela.aoSalvar = null;
  janela.passar = null;
  servidor.lerTudo.mockReset();
  servidor.lerIds.mockReset();
  servidor.excluirVarios.mockReset();
  servidor.pedirMais.mockReset();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  csv.baixar.mockClear();
});

describe("ContactsPage: cabeçalho", () => {
  it("título, contagem, \"Mais ações\" e \"Novo contato\"", () => {
    abrirEm();
    expect(titulo()).toHaveTextContent("Contatos");
    expect(screen.getByText("3 contatos")).toBeInTheDocument();
    expect(screen.getByTestId("contact-new")).toHaveTextContent("Novo contato");
    expect(screen.getByTestId("contacts-mais")).toHaveAccessibleName("Mais ações");
  });

  it("um contato só fica no singular", () => {
    banco.contatos = [ANA];
    abrirEm();
    expect(screen.getByText("1 contato")).toBeInTheDocument();
  });

  it("o \"Mais ações\" tem importar, exportar, duplicatas e, depois do separador, Grupos e Tags", () => {
    abrirEm();
    abrirMenu();
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Importar contatos", "Exportar a lista", "Verificar duplicatas", "Grupos", "Tags",
    ]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    expect(screen.getByTestId("contacts-check-duplicates")).toHaveTextContent("Verificar duplicatas");
  });

  it("o arquivo tem a coluna \"Pontuação\" (e não \"Score\"), com o número de cada contato", () => {
    banco.contatos = [contato("c1", "Ana", "lead", { lead_score: 82 })];
    abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    const [, conteudo] = csv.baixar.mock.calls[0] as [string, string];
    const { headers, rows } = parseCsv(conteudo);
    expect(headers).toContain("Pontuação");
    expect(headers).not.toContain("Score");
    expect(rows[0][headers.indexOf("Pontuação")]).toBe("82");
  });

  it("exportar baixa a lista do filtro com \"E-mail\" e avisa quantos saíram", () => {
    abrirEm();
    fireEvent.click(status(/^Lead/));
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    expect(csv.baixar).toHaveBeenCalledTimes(1);
    const [, conteudo] = csv.baixar.mock.calls[0];
    expect(conteudo).toContain("E-mail");
    expect(conteudo).toContain("Ana");
    expect(conteudo).not.toContain("Caio");
    // A origem sai com o nome da tela, e não com o do banco.
    expect(conteudo).toContain("Formulário de captura");
    expect(conteudo).not.toContain("capture_form");
    expect(toast.success).toHaveBeenCalledWith("2 contatos exportados.");
  });
});

describe("ContactsPage: filtros", () => {
  it("o status fica à vista com quantos contatos tem cada um", () => {
    abrirEm();
    const grupo = screen.getByRole("radiogroup", { name: "Filtrar por status" });
    expect(grupo).toHaveAttribute("data-testid", "contact-status");
    expect(within(grupo).getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Todos, 3", "Lead, 2", "Prospect, 0", "Cliente, 1", "Perdido, 0",
    ]);
    expect(status(/^Todos/)).toHaveAttribute("aria-checked", "true");
  });

  it("escolher um status mostra só os contatos dele", () => {
    abrirEm();
    fireEvent.click(status(/^Cliente/));
    expect(nomes()).toEqual(["Caio"]);
  });

  it("a busca acha por nome e por empresa, e a contagem do status não muda", () => {
    abrirEm();
    expect(busca()).toHaveAttribute("data-testid", "contact-search");
    expect(busca()).toHaveAttribute("placeholder", "Nome, e-mail, telefone ou empresa");
    fireEvent.change(busca(), { target: { value: "acme" } });
    expect(nomes()).toEqual(["Ana"]);
    fireEvent.change(busca(), { target: { value: "bia" } });
    expect(nomes()).toEqual(["Bia"]);
    expect(status(/^Todos/)).toHaveAccessibleName("Todos, 3");
  });

  it("sem resultado no filtro, \"Limpar filtros\" limpa a busca e o status", () => {
    abrirEm();
    fireEvent.click(status(/^Cliente/));
    fireEvent.change(busca(), { target: { value: "ana" } });
    expect(nomes()).toEqual([]);
    expect(screen.getByRole("heading", { name: "Nenhum contato com este filtro" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(busca()).toHaveValue("");
    expect(status(/^Todos/)).toHaveAttribute("aria-checked", "true");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });

  it("sem resultado só pela busca, o vazio fala da busca (AOV-4)", () => {
    abrirEm();
    fireEvent.change(busca(), { target: { value: "zzz" } });
    expect(screen.getByRole("heading", { name: "Nenhum contato com esta busca" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(busca()).toHaveValue("");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });
});

describe("ContactsPage: a busca e os filtros no endereço (VEN-22)", () => {
  it("vão para o endereço sem criar passo no \"voltar\", e o padrão sai dele", () => {
    const { router, endereco } = abrirEm();
    fireEvent.click(status(/^Lead/));
    expect(endereco()).toBe("?status=lead");
    fireEvent.change(busca(), { target: { value: "bia" } });
    expect(endereco()).toBe("?status=lead&busca=bia");
    expect(router.state.historyAction).toBe("REPLACE");
    fireEvent.click(status(/^Todos/));
    fireEvent.change(busca(), { target: { value: "" } });
    expect(endereco()).toBe("");
  });

  it("voltar da ficha (o endereço de antes) abre com a mesma lista", () => {
    abrirEm("/contacts?status=lead&busca=bia");
    expect(busca()).toHaveValue("bia");
    expect(status(/^Lead/)).toHaveAttribute("aria-checked", "true");
    expect(nomes()).toEqual(["Bia"]);
    expect(servidor.lista).toHaveBeenLastCalledWith(expect.objectContaining({ busca: "bia", status: "lead" }));
  });

  it("\"Limpar filtros\" tira a busca e os filtros do endereço e deixa a ordem", () => {
    const { endereco } = abrirEm("/contacts?ordem=pontuacao&status=customer&busca=ana");
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(endereco()).toBe("?ordem=pontuacao");
    expect(busca()).toHaveValue("");
    expect(nomes()).toHaveLength(3);
  });

  it("status desconhecido no endereço vale \"Todos\"", () => {
    abrirEm("/contacts?status=qualquer");
    expect(status(/^Todos/)).toHaveAttribute("aria-checked", "true");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });
});

describe("ContactsPage: ordem", () => {
  // Como vêm do banco: os mais recentes primeiro.
  const DUDA = contato("c4", "Duda", "lead", { lead_score: 40 });
  const EDU = contato("c5", "Edu", "lead", { lead_score: 90 });
  const ARTUR = contato("c6", "Artur", "lead", { lead_score: 40 });
  const ordenar = () => screen.getByRole("combobox", { name: "Ordenar contatos" });

  beforeEach(() => {
    banco.contatos = [DUDA, EDU, ARTUR];
  });

  it("começa em \"Mais recentes\", a ordem em que os contatos chegam, sem nada no endereço", () => {
    const { ordemNaUrl } = abrirEm();
    expect(ordenar()).toHaveAttribute("data-testid", "contact-ordem");
    expect(ordenar()).toHaveValue("recentes");
    expect(within(ordenar()).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Mais recentes", "Maior pontuação",
    ]);
    expect(nomes()).toEqual(["Duda", "Edu", "Artur"]);
    expect(ordemNaUrl()).toBeNull();
  });

  it("\"Maior pontuação\" põe a maior primeiro e, no empate, ordena pelo nome", () => {
    abrirEm();
    fireEvent.change(ordenar(), { target: { value: "pontuacao" } });
    expect(nomes()).toEqual(["Edu", "Artur", "Duda"]);
  });

  it("a ordem vai para o endereço sem criar passo no \"voltar\", e o padrão sai dele", () => {
    const { router, ordemNaUrl } = abrirEm();
    fireEvent.change(ordenar(), { target: { value: "pontuacao" } });
    expect(ordemNaUrl()).toBe("pontuacao");
    expect(router.state.historyAction).toBe("REPLACE");

    fireEvent.change(ordenar(), { target: { value: "recentes" } });
    expect(ordemNaUrl()).toBeNull();
    expect(router.state.location.search).toBe("");
    expect(nomes()).toEqual(["Duda", "Edu", "Artur"]);
  });

  it("o endereço ?ordem=pontuacao (o antigo /lead-scoring) já abre ordenado", () => {
    abrirEm("/contacts?ordem=pontuacao");
    expect(ordenar()).toHaveValue("pontuacao");
    expect(nomes()).toEqual(["Edu", "Artur", "Duda"]);
  });

  it("ordem desconhecida no endereço vale \"Mais recentes\"", () => {
    abrirEm("/contacts?ordem=qualquer");
    expect(ordenar()).toHaveValue("recentes");
    expect(nomes()).toEqual(["Duda", "Edu", "Artur"]);
  });

  it("a ordem vale junto com o filtro de status e a busca", () => {
    banco.contatos = [DUDA, EDU, ARTUR, contato("c7", "Bia", "customer", { lead_score: 99 })];
    abrirEm("/contacts?ordem=pontuacao");
    fireEvent.click(status(/^Lead/));
    expect(nomes()).toEqual(["Edu", "Artur", "Duda"]);
    fireEvent.change(busca(), { target: { value: "d" } });
    expect(nomes()).toEqual(["Edu", "Duda"]);
  });

  it("o arquivo exportado sai na ordem da tela", () => {
    abrirEm("/contacts?ordem=pontuacao");
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    const [, conteudo] = csv.baixar.mock.calls[0] as [string, string];
    expect(parseCsv(conteudo).rows.map((r) => r[0])).toEqual(["Edu", "Artur", "Duda"]);
  });

  describe("no celular", () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = ((consulta: string) => ({
        matches: consulta === CONSULTA_DO_CELULAR,
        media: consulta,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    });
    afterEach(() => {
      window.matchMedia = original;
    });

    const item = (nome: string) =>
      screen.getAllByTestId("contact-row").find((r) => r.getAttribute("data-contact-name") === nome) as HTMLElement;

    it("em \"Mais recentes\" o item mostra o e-mail, sem a pontuação", () => {
      abrirEm();
      expect(screen.getByRole("list", { name: "Contatos" })).toBeInTheDocument();
      expect(item("Edu")).toHaveTextContent("edu@x.com");
      expect(item("Edu")).not.toHaveTextContent("pontos");
    });

    it("em \"Maior pontuação\" o item mostra a pontuação depois do e-mail", () => {
      abrirEm();
      fireEvent.change(ordenar(), { target: { value: "pontuacao" } });
      expect(item("Edu")).toHaveTextContent("edu@x.com · 90 pontos");
      expect(item("Duda")).toHaveTextContent("duda@x.com · 40 pontos");
    });
  });

  it("a ordem fica no endereço ao abrir Grupos, e o seletor só aparece na lista", () => {
    const { vista, ordemNaUrl } = abrirEm("/contacts?ordem=pontuacao");
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));
    expect(vista()).toBe("grupos");
    expect(ordemNaUrl()).toBe("pontuacao");
    expect(screen.queryByRole("combobox", { name: "Ordenar contatos" })).toBeNull();
  });
});

describe("ContactsPage: Grupos e Tags pelo menu", () => {
  it("Grupos abre no lugar da lista, com ?vista=grupos e o \"Voltar para os contatos\"", () => {
    const { vista } = abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));

    expect(vista()).toBe("grupos");
    expect(titulo()).toHaveTextContent("Grupos de contatos");
    expect(screen.getByTestId("painel-grupos")).toBeInTheDocument();
    expect(screen.queryByText("3 contatos")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Buscar contatos" })).toBeNull();
    expect(screen.queryAllByTestId("contact-row")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Voltar para os contatos" }));
    expect(vista()).toBeNull();
    expect(titulo()).toHaveTextContent("Contatos");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });

  it("o \"Voltar para os contatos\" é um passo para trás: o \"avançar\" do navegador reabre Grupos", async () => {
    const { router, vista } = abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar para os contatos" }));
    await waitFor(() => expect(vista()).toBeNull());
    await act(() => router.navigate(1));
    expect(vista()).toBe("grupos");
  });

  it("o \"voltar\" do navegador sai de Tags e volta para a lista, com a busca de antes", async () => {
    const { router, vista } = abrirEm();
    fireEvent.change(busca(), { target: { value: "bia" } });
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Tags" }));
    expect(vista()).toBe("tags");
    expect(titulo()).toHaveTextContent("Tags");
    expect(screen.getByTestId("painel-tags")).toBeInTheDocument();

    await act(() => router.navigate(-1));
    expect(vista()).toBeNull();
    expect(titulo()).toHaveTextContent("Contatos");
    expect(busca()).toHaveValue("bia");
  });

  it("de Grupos para Tags troca no lugar: um \"voltar\" só já leva à lista", async () => {
    const { router, vista } = abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Tags" }));
    expect(vista()).toBe("tags");
    await act(() => router.navigate(-1));
    expect(vista()).toBeNull();
  });

  it("pelo link direto (?vista=tags), o \"Voltar para os contatos\" troca para a lista sem sair da tela", () => {
    const { router, vista } = abrirEm("/contacts?vista=tags");
    expect(titulo()).toHaveTextContent("Tags");
    fireEvent.click(screen.getByRole("button", { name: "Voltar para os contatos" }));
    expect(vista()).toBeNull();
    expect(router.state.location.pathname).toBe("/contacts");
    expect(titulo()).toHaveTextContent("Contatos");
  });

  it("em Grupos, o menu não exporta nem repete a vista: mostra Importar, Duplicatas e Tags", () => {
    abrirEm("/contacts?vista=grupos");
    abrirMenu();
    expect(within(screen.getByRole("menu")).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Importar contatos", "Verificar duplicatas", "Tags",
    ]);
  });

  it("em Tags, o menu mostra Importar, Duplicatas e Grupos", () => {
    abrirEm("/contacts?vista=tags");
    abrirMenu();
    expect(within(screen.getByRole("menu")).getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Importar contatos", "Verificar duplicatas", "Grupos",
    ]);
  });

  it("em Grupos, a ação do cabeçalho é \"Novo grupo\", e ela abre a janela do painel", () => {
    abrirEm("/contacts?vista=grupos");
    expect(screen.queryByTestId("contact-new")).toBeNull();
    expect(screen.queryByText("janela do grupo novo")).toBeNull();
    fireEvent.click(screen.getByTestId("group-new"));
    expect(screen.getByTestId("group-new")).toHaveTextContent("Novo grupo");
    expect(screen.getByText("janela do grupo novo")).toBeInTheDocument();
  });

  it("em Tags, não há ação principal no cabeçalho", () => {
    abrirEm("/contacts?vista=tags");
    expect(screen.queryByTestId("contact-new")).toBeNull();
    expect(screen.queryByTestId("group-new")).toBeNull();
  });

  it("o \"Voltar para os contatos\" fica acima do título, com o ícone alinhado a ele", () => {
    abrirEm("/contacts?vista=grupos");
    const voltar = screen.getByTestId("contacts-voltar");
    expect(voltar.compareDocumentPosition(titulo()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(voltar.closest("header")).toBeNull();
    expect(voltar.className).toContain("-ml-[var(--via-esp-4)]");
  });

  it("ao voltar pelo botão, o foco vai para a busca", async () => {
    abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar para os contatos" }));
    await waitFor(() => expect(busca()).toHaveFocus());
  });

  it("pelo link direto, o voltar também leva o foco à busca", async () => {
    abrirEm("/contacts?vista=tags");
    fireEvent.click(screen.getByRole("button", { name: "Voltar para os contatos" }));
    await waitFor(() => expect(busca()).toHaveFocus());
  });

  it("vista desconhecida no endereço abre a lista", () => {
    abrirEm("/contacts?vista=qualquer");
    expect(titulo()).toHaveTextContent("Contatos");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });
});

describe("ContactsPage: resultado de salvar", () => {
  /** A janela salva antes de a lista recarregar; a recarga traz o contato e a versão nova. */
  function salvar(salvo: Omit<Salvo, "desde">, depois: Contact[]) {
    const desde = 1000;
    banco.contatos = depois;
    banco.versao = desde + 1;
    act(() => janela.aoSalvar!({ ...salvo, desde }));
  }

  it("a janela da lista recebe o aoSalvar (e por isso não avisa sozinha)", () => {
    abrirEm();
    fireEvent.click(screen.getByTestId("contact-new"));
    expect(screen.getByTestId("janela-contato")).toBeInTheDocument();
    expect(janela.aoSalvar).toBeTypeOf("function");
  });

  it("criado e visível: a linha fica destacada, sem aviso", () => {
    abrirEm();
    const novo = contato("c9", "Duda", "lead");
    salvar({ id: "c9", criado: true }, [novo, ANA, BIA, CAIO]);
    const linha = screen.getAllByTestId("contact-row").find((r) => r.getAttribute("data-contact-name") === "Duda")!;
    expect(linha.className).toMatch(/linhaDestaque/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("criado e escondido pelo filtro: avisa", () => {
    abrirEm();
    fireEvent.click(status(/^Cliente/));
    salvar({ id: "c9", criado: true }, [contato("c9", "Duda", "lead"), ANA, BIA, CAIO]);
    expect(toast.success).toHaveBeenCalledWith("Contato criado. Ele não aparece com o filtro de agora.");
  });

  it("editado e fora do filtro: avisa que saiu", () => {
    abrirEm();
    fireEvent.change(busca(), { target: { value: "bia" } });
    salvar({ id: "c2", criado: false }, [ANA, contato("c2", "Beatriz", "lead"), CAIO]);
    expect(toast.success).toHaveBeenCalledWith("Contato salvo. Ele saiu do filtro de agora.");
  });

  it("editado e ainda no filtro: destaca, sem aviso", () => {
    abrirEm();
    fireEvent.click(status(/^Lead/));
    salvar({ id: "c2", criado: false }, [ANA, contato("c2", "Bia", "lead", { lead_score: 90 }), CAIO]);
    expect(screen.getAllByTestId("contact-row")[1].className).toMatch(/linhaDestaque/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("o salvo que nem veio na lista: o aviso simples", () => {
    abrirEm();
    salvar({ id: "c9", criado: true }, [ANA, BIA, CAIO]);
    expect(toast.success).toHaveBeenCalledWith("Contato criado.");
  });
});

describe("ContactsPage: a base inteira, no servidor", () => {
  it("a busca, o status e a ordem vão para o servidor, e a tela mostra o que ele devolve", () => {
    abrirEm("/contacts?ordem=pontuacao");
    fireEvent.click(status(/^Lead/));
    fireEvent.change(busca(), { target: { value: "  bia " } });
    expect(servidor.lista).toHaveBeenLastCalledWith({ busca: "bia", status: "lead", responsavel: null, ordem: "pontuacao" });
  });

  it("com mais contatos do que cabem na tela, o fim da lista pede a próxima página", () => {
    banco.naTela = 2;
    abrirEm();
    expect(nomes()).toEqual(["Ana", "Bia"]);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar mais" }));
    expect(servidor.pedirMais).toHaveBeenCalledTimes(1);
  });

  it("a contagem do título é a da base, não a do que já rolou", () => {
    banco.naTela = 2;
    abrirEm();
    expect(screen.getByText("3 contatos")).toBeInTheDocument();
    expect(status(/^Todos/)).toHaveAccessibleName("Todos, 3");
  });

  it("exportar leva todos os do filtro, também os que não rolaram", async () => {
    banco.naTela = 1;
    servidor.lerTudo.mockResolvedValue([ANA, BIA]);
    abrirEm();
    fireEvent.click(status(/^Lead/));
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("2 contatos exportados."));
    expect(servidor.lerTudo).toHaveBeenCalledWith({ busca: "", status: "lead", responsavel: null, ordem: "recentes" });
    expect(parseCsv(csv.baixar.mock.calls[0][1] as string).rows.map((r) => r[0])).toEqual(["Ana", "Bia"]);
  });

  it("se a leitura da base falha no meio, avisa e não baixa um arquivo pela metade", async () => {
    banco.naTela = 1;
    servidor.lerTudo.mockRejectedValue(new Error("caiu"));
    abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível exportar a lista. Tente de novo."));
    expect(csv.baixar).not.toHaveBeenCalled();
  });
});

describe("ContactsPage: de quem é cada cliente", () => {
  const DE_RUI = contato("c1", "Ana", "lead", { owner_id: "u1" });
  const DE_LIA = contato("c2", "Bia", "lead", { owner_id: "u2" });
  const DE_NINGUEM = contato("c3", "Caio", "customer");
  const filtroDeDono = () => screen.queryByRole("combobox", { name: "Filtrar por responsável" });
  const colunaDaLinha = (nome: string) =>
    screen.getAllByTestId("contact-row").find((r) => r.getAttribute("data-contact-name") === nome)!;

  beforeEach(() => {
    banco.contatos = [DE_RUI, DE_LIA, DE_NINGUEM];
    porNaEquipe({ id: "u2", full_name: "Lia" }, RUI, { id: "u3", full_name: "Zeca" });
  });

  it("com uma pessoa só na equipe, nada de responsável na tela", () => {
    porNaEquipe(RUI);
    abrirEm();
    expect(filtroDeDono()).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Responsável" })).toBeNull();
    abrirMenu();
    expect(screen.queryByTestId("contacts-passar")).toBeNull();
  });

  it("o administrador filtra por qualquer pessoa e vê o nome em cada linha", () => {
    abrirEm();
    expect(within(filtroDeDono()!).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Todos os responsáveis", "Rui (você)", "Lia", "Zeca", "Sem responsável",
    ]);
    expect(screen.getByRole("columnheader", { name: "Responsável" })).toBeInTheDocument();
    expect(colunaDaLinha("Ana")).toHaveTextContent("Rui (você)");
    expect(colunaDaLinha("Bia")).toHaveTextContent("Lia");
    expect(colunaDaLinha("Caio")).toHaveTextContent("Sem responsável");
  });

  it("filtrar por uma pessoa mostra só os dela, muda a contagem e fica no endereço", () => {
    const { router } = abrirEm();
    fireEvent.change(filtroDeDono()!, { target: { value: "u2" } });
    expect(nomes()).toEqual(["Bia"]);
    expect(screen.getByText("1 contato")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?responsavel=u2");

    fireEvent.change(filtroDeDono()!, { target: { value: "sem" } });
    expect(nomes()).toEqual(["Caio"]);
  });

  it("o endereço com alguém de fora da equipe não esvazia a lista", () => {
    abrirEm("/contacts?responsavel=quem-nao-existe");
    expect(filtroDeDono()).toHaveValue("todos");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });

  it("o vendedor não tem filtro, coluna nem \"Passar\", e o endereço com outra pessoa não vale", () => {
    entrarComo("vendedor");
    abrirEm("/contacts?responsavel=u2");
    expect(filtroDeDono()).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Responsável" })).toBeNull();
    expect(servidor.lista).toHaveBeenLastCalledWith(expect.objectContaining({ responsavel: null }));
    abrirMenu();
    expect(screen.queryByTestId("contacts-passar")).toBeNull();
  });

  it("o vendedor que também vê a fila separa os dele dos que ainda não são de ninguém", () => {
    entrarComo("vendedorComFila");
    abrirEm();
    expect(within(filtroDeDono()!).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Todos os responsáveis", "Rui (você)", "Sem responsável",
    ]);
    abrirMenu();
    expect(screen.queryByTestId("contacts-passar")).toBeNull();
  });

  it("\"Passar para outra pessoa\" abre a janela com o filtro da tela", () => {
    abrirEm("/contacts?responsavel=u2");
    abrirMenu();
    fireEvent.click(screen.getByTestId("contacts-passar"));
    expect(janela.passar).toEqual({ busca: "", status: null, responsavel: "u2", ordem: "recentes" });
    // Pelo menu, vai a lista inteira, e não só quem estiver marcado.
    expect(janela.marcados).toBeUndefined();
  });

  it("sem ninguém na lista, \"Passar\" diz o motivo em vez de abrir a janela", () => {
    abrirEm();
    fireEvent.change(busca(), { target: { value: "ninguém com este nome" } });
    abrirMenu();
    fireEvent.click(screen.getByTestId("contacts-passar"));
    expect(janela.passar).toBeNull();
    expect(toast.error).toHaveBeenCalledWith("Não há contatos para passar com o filtro atual.");
  });

  it("o arquivo exportado leva o responsável, sem o \"(você)\"", () => {
    abrirEm();
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Exportar a lista" }));
    const { headers, rows } = parseCsv(csv.baixar.mock.calls[0][1] as string);
    const coluna = headers.indexOf("Responsável");
    expect(rows.map((r) => r[coluna])).toEqual(["Rui", "Lia", ""]);
  });

  it("\"Limpar filtros\" também tira o responsável", () => {
    const { router } = abrirEm("/contacts?responsavel=u3");
    expect(nomes()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(router.state.location.search).toBe("");
    expect(nomes()).toEqual(["Ana", "Bia", "Caio"]);
  });
});

describe("ContactsPage: vários contatos de uma vez", () => {
  const caixa = (nome: string) => screen.getByRole("checkbox", { name: `Marcar ${nome}` });
  const barra = () => screen.queryByTestId("contatos-barra");
  const marcados = () => screen.getAllByRole("checkbox").filter((c) => c.getAttribute("aria-checked") === "true")
    .map((c) => c.getAttribute("aria-label")!.replace("Marcar ", ""));

  beforeEach(() => porNaEquipe({ id: "u2", full_name: "Lia" }, RUI));

  it("a barra só aparece com alguém marcado, conta quantos são e some ao desmarcar", () => {
    abrirEm();
    expect(barra()).toBeNull();
    fireEvent.click(caixa("Ana"));
    expect(barra()).toHaveTextContent("1 marcado");
    fireEvent.click(caixa("Caio"));
    expect(barra()).toHaveTextContent("2 marcados");
    fireEvent.click(caixa("Ana"));
    expect(marcados()).toEqual(["Caio"]);
    fireEvent.click(screen.getByTestId("contatos-desmarcar"));
    expect(barra()).toBeNull();
    expect(marcados()).toEqual([]);
  });

  it("com o Shift, marca do último clicado até aqui", () => {
    abrirEm();
    fireEvent.click(caixa("Ana"));
    fireEvent.click(caixa("Caio"), { shiftKey: true });
    expect(marcados()).toEqual(["Ana", "Bia", "Caio"]);
  });

  it("mudou a busca ou o filtro, a marcação começa de novo: ninguém exclui quem não está vendo", () => {
    abrirEm();
    fireEvent.click(caixa("Ana"));
    fireEvent.change(busca(), { target: { value: "caio" } });
    expect(barra()).toBeNull();
    fireEvent.change(busca(), { target: { value: "" } });
    fireEvent.click(caixa("Bia"));
    fireEvent.click(status(/^Lead/));
    expect(marcados()).toEqual([]);
    // A ordem não muda quem está na lista: a marcação fica.
    fireEvent.click(caixa("Bia"));
    fireEvent.change(screen.getByRole("combobox", { name: "Ordenar contatos" }), { target: { value: "pontuacao" } });
    expect(marcados()).toEqual(["Bia"]);
  });

  it("\"Marcar todos\" com a lista toda na tela não pergunta nada ao servidor, e o botão sai", async () => {
    abrirEm();
    fireEvent.click(caixa("Ana"));
    await act(async () => void fireEvent.click(screen.getByTestId("contatos-marcar-todos")));
    expect(marcados()).toEqual(["Ana", "Bia", "Caio"]);
    expect(servidor.lerIds).not.toHaveBeenCalled();
    expect(screen.queryByTestId("contatos-marcar-todos")).toBeNull();
  });

  it("\"Marcar todos\" alcança também quem ainda não rolou, com o filtro da tela", async () => {
    banco.naTela = 1;
    servidor.lerIds.mockResolvedValue(["c1", "c2"]);
    abrirEm("/contacts?status=lead");
    fireEvent.click(caixa("Ana"));
    await act(async () => void fireEvent.click(screen.getByTestId("contatos-marcar-todos")));
    expect(servidor.lerIds).toHaveBeenCalledWith({ busca: "", status: "lead", responsavel: null, ordem: "recentes" });
    expect(barra()).toHaveTextContent("2 marcados");
    expect(screen.queryByTestId("contatos-marcar-todos")).toBeNull();
  });

  it("se não deu para marcar a lista inteira, avisa e fica quem já estava", async () => {
    banco.naTela = 1;
    servidor.lerIds.mockRejectedValue(new Error("caiu"));
    abrirEm();
    fireEvent.click(caixa("Ana"));
    await act(async () => void fireEvent.click(screen.getByTestId("contatos-marcar-todos")));
    expect(toast.error).toHaveBeenCalledWith("Não foi possível marcar a lista inteira. Tente de novo.");
    expect(barra()).toHaveTextContent("1 marcado");
  });

  it("passar leva só os marcados, e quem passou sai da marcação", () => {
    abrirEm();
    fireEvent.click(caixa("Ana"));
    fireEvent.click(caixa("Caio"));
    fireEvent.click(screen.getByTestId("contatos-passar"));
    expect(janela.passar).not.toBeNull();
    expect(janela.marcados).toEqual(["c1", "c3"]);
    act(() => janela.aoPassar?.());
    expect(barra()).toBeNull();
  });

  it("quem vai criar a primeira tag volta com os mesmos marcados", async () => {
    abrirEm();
    fireEvent.click(caixa("Ana"));
    fireEvent.click(caixa("Bia"));
    fireEvent.click(screen.getByTestId("contatos-tag"));
    fireEvent.click(await screen.findByTestId("contatos-criar-tag"));
    expect(screen.getByTestId("painel-tags")).toBeInTheDocument();
    expect(barra()).toBeNull();
    await act(async () => void fireEvent.click(screen.getByTestId("contacts-voltar")));
    expect(marcados()).toEqual(["Ana", "Bia"]);
    expect(barra()).toHaveTextContent("2 marcados");
  });

  it("quem só cuida dos próprios clientes marca e exclui, mas não passa", () => {
    entrarComo("vendedor");
    abrirEm();
    fireEvent.click(caixa("Ana"));
    expect(screen.getByTestId("contatos-excluir")).toBeInTheDocument();
    expect(screen.queryByTestId("contatos-passar")).toBeNull();
  });

  it("excluir pede confirmação, manda só os marcados e fecha a barra", async () => {
    servidor.excluirVarios.mockResolvedValue(["c1", "c2"]);
    abrirEm();
    fireEvent.click(caixa("Ana"));
    fireEvent.click(caixa("Bia"));
    fireEvent.click(screen.getByTestId("contatos-excluir"));
    expect(servidor.excluirVarios).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(screen.getByTestId("contatos-excluir-sim")));
    expect(servidor.excluirVarios).toHaveBeenCalledWith(["c1", "c2"]);
    expect(barra()).toBeNull();
  });
});
