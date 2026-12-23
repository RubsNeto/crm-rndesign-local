import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Contact } from "@/hooks/useContacts";
import { entrarComo } from "@/test/alcanceDeTeste";
import { porNaEquipe } from "@/test/equipeDeTeste";
import { ContactDrawer } from "./ContactDrawer";

const ANA = {
  id: "c1", first_name: "Ana", last_name: "Souza", email: null, phone: "1133334444",
  whatsapp_phone: null, title: null, status: "prospect", company_id: null, company: null,
  owner_id: null as string | null, source: null as string | null, custom_fields: {}, lead_score: 72, created_at: "2026-11-12T15:00:00Z",
  contact_tags: [{ tag: { id: "t1", name: "VIP", color: "#ff0000" } }],
} as unknown as Contact;

vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));
vi.mock("@/hooks/useListaDeContatos", () => ({ useFicarComOContato: () => ({ mutateAsync: vi.fn(), isPending: false }) }));
vi.mock("@/hooks/useContacts", async (original) => ({
  ...(await original<typeof import("@/hooks/useContacts")>()),
  useContact: () => ({ data: ANA, isLoading: false }),
}));
const conversas = vi.hoisted(() => ({ lista: [] as { id: string }[] }));
vi.mock("@/hooks/useConversations", () => ({ useConversasDoContato: () => ({ data: conversas.lista }) }));
vi.mock("@/hooks/useTags", () => ({
  useTags: () => ({ data: [] }),
  useSetContactTags: () => ({ mutateAsync: vi.fn() }),
}));
const historico = vi.hoisted(() => ({ itens: [] as Record<string, unknown>[] }));
vi.mock("@/hooks/useContactTimeline", () => ({ useContactTimeline: () => ({ data: historico.itens, isLoading: false }) }));

function EstadoDoHistorico() {
  return <p data-testid="historico">{JSON.stringify(useLocation().state)}</p>;
}
function abrir(url = "/contacts") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <ContactDrawer contactId="c1" onOpenChange={vi.fn()} onEdit={vi.fn()} />
      <EstadoDoHistorico />
    </MemoryRouter>,
  );
}

describe("ContactDrawer", () => {
  it("leva à ficha completa do contato", () => {
    abrir();
    expect(screen.getByTestId("contact-ver-ficha")).toHaveAttribute("href", "/contacts/c1");
  });

  it("da lista de contatos, leva junto a busca e os filtros, para a ficha saber voltar (VEN-22)", () => {
    abrir("/contacts?status=lead&busca=ana");
    fireEvent.click(screen.getByTestId("contact-ver-ficha"));
    expect(screen.getByTestId("historico")).toHaveTextContent('{"lista":"?status=lead&busca=ana"}');
    cleanup();
    // De outra tela (a gaveta também abre em Empresas), não há lista de contatos para voltar.
    abrir("/companies?busca=ana");
    fireEvent.click(screen.getByTestId("contact-ver-ficha"));
    expect(screen.getByTestId("historico")).toHaveTextContent("null");
  });

  it("com conversa, leva a ela; sem nenhuma, o botão não aparece", () => {
    abrir();
    expect(screen.queryByTestId("contact-abrir-conversa")).toBeNull();
    cleanup();
    conversas.lista = [{ id: "conv1" }];
    abrir();
    expect(screen.getByTestId("contact-abrir-conversa")).toHaveAttribute("href", "/whatsapp?conversa=conv1");
    conversas.lista = [];
  });

  it("a pontuação vem em pontos, sem \"Score\"", () => {
    abrir();
    expect(screen.getByText("72 pontos")).toBeInTheDocument();
    expect(screen.queryByText(/Score/)).toBeNull();
  });

  it("o status vem com o ponto, como na lista, e não com o ícone que parece carregando", () => {
    abrir();
    const status = screen.getByText("Prospect");
    expect(status.querySelector("svg")).toBeNull();
    expect(status.querySelector('[aria-hidden="true"] > span')).not.toBeNull();
  });

  it("diz \"E-mail\" e, no campo vazio, \"Não informado\"", () => {
    abrir();
    const rotulo = screen.getByText("E-mail");
    expect(rotulo.parentElement).toHaveTextContent("Não informado");
  });

  it("quem veio de um anúncio: a origem pelo nome, a campanha e o link", () => {
    Object.assign(ANA, { source: "meta_ads", custom_fields: { utm_campaign: "Implantes", anuncio_url: "https://fb.me/a" } });
    abrir();
    expect(screen.getByText("Origem").parentElement).toHaveTextContent("Anúncio na Meta");
    expect(screen.getByText("Campanha").parentElement).toHaveTextContent("Implantes");
    expect(screen.getByRole("link", { name: "Ver anúncio" })).toHaveAttribute("href", "https://fb.me/a");
    Object.assign(ANA, { source: null, custom_fields: {} });
  });

  it("a tag tem o ponto com a cor dela e o nome em texto", () => {
    abrir();
    const tag = screen.getByTestId("contact-drawer-tag");
    expect(tag).toHaveTextContent("VIP");
    expect(tag.querySelector("[aria-hidden='true']")).toHaveStyle({ background: "#ff0000" });
  });
});

describe("ContactDrawer: o histórico", () => {
  it("a hora é a de Brasília, em qualquer fuso (VEN-31)", () => {
    const fuso = process.env.TZ;
    process.env.TZ = "Asia/Tokyo";
    historico.itens = [{ id: "n1", kind: "activity", title: "Ligou pedindo preço", body: null, at: "2026-11-18T23:30:00Z" }];
    try {
      abrir();
      const item = screen.getByText("Ligou pedindo preço").closest("li")!;
      expect(item.querySelector("time")).toHaveTextContent("18 de nov. de 2026, 20:30");
    } finally {
      process.env.TZ = fuso;
      historico.itens = [];
    }
  });
});

describe("ContactDrawer: de quem é o cliente", () => {
  beforeEach(() => {
    entrarComo("admin");
    porNaEquipe({ id: "u1", full_name: "Rui" }, { id: "u2", full_name: "Lia" });
    ANA.owner_id = "u2";
  });

  it("com mais de uma pessoa na equipe, mostra o responsável", () => {
    abrir();
    expect(screen.getByText("Responsável").parentElement).toHaveTextContent("Lia");
  });

  it("sozinho na empresa, não mostra", () => {
    porNaEquipe({ id: "u1", full_name: "Rui" });
    abrir();
    expect(screen.queryByText("Responsável")).toBeNull();
  });

  it("o vendedor fica com o cliente sem dono direto da ficha", () => {
    entrarComo("vendedorComFila");
    ANA.owner_id = null;
    abrir();
    expect(screen.getByText("Responsável").parentElement).toHaveTextContent("Sem responsável");
    expect(screen.getByRole("button", { name: "Assumir cliente" })).toBeInTheDocument();
  });
});
