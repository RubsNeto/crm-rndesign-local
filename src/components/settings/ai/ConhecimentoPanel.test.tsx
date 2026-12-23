import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";
import { DocumentosPanel, FatosPanel, PendenciasPanel } from "./ConhecimentoPanel";

/** A validade do fato vai até o fim do dia em Brasília (CFG-12), e o material arquivado tem volta (CFG-26). */
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("sonner", () => ({ toast: avisos }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

type Linha = Record<string, unknown>;
let docs: Linha[];
let fatos: Linha[];

const DOC = { id: "d1", title: "Política de troca", status: "approved", is_active: true, chunk_count: 1, doc_type: "texto", file_name: null, updated_at: "2026-11-20T12:00:00Z", error_message: null, ingestion_report: null };
const FATO = { id: "f1", title: "Promoção de fim de ano", category: "preços", question: null, fact: "20% de desconto.", always_include: true, status: "confirmed", updated_at: "2026-11-20T12:00:00Z", expires_at: null };

function responder(p: PedidoDeTeste): unknown {
  const linhas = p.tabela === "knowledge_documents" ? docs : fatos;
  if (p.acao === "select") {
    const so = filtro(p, "eq", "status");
    const menos = filtro(p, "neq", "status");
    return linhas.filter((l) => (so === undefined || l.status === so) && (menos === undefined || l.status !== menos)).map((l) => ({ ...l }));
  }
  const linha = linhas.find((l) => l.id === filtro(p, "eq", "id"));
  if (linha) Object.assign(linha, p.dados);
  else linhas.push({ id: "novo", ...(p.dados as Linha) });
  return [linha ?? linhas[linhas.length - 1]];
}

beforeEach(() => {
  docs = [{ ...DOC }, { ...DOC, id: "d2", title: "Tabela antiga", status: "archived", is_active: false }];
  fatos = [{ ...FATO }];
  avisos.success.mockReset();
  avisos.error.mockReset();
  servidor.zerar();
  servidor.responder = responder;
  Element.prototype.scrollIntoView = vi.fn();
});

function montar(tela: React.ReactElement) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  return render(<QueryClientProvider client={cliente}>{tela}</QueryClientProvider>);
}
async function escolherNoMenu(rotuloDoMenu: string, item: string) {
  fireEvent.keyDown(await screen.findByRole("button", { name: rotuloDoMenu }), { key: "Enter" });
  await act(async () => { fireEvent.click(await screen.findByRole("menuitem", { name: item })); });
}

describe("enquanto grava, o menu não repete o pedido (TRV-10)", () => {
  /** O banco não responde à gravação: ela fica em andamento. */
  const semResposta = (p: PedidoDeTeste) => (p.acao === "select" ? responder(p) : new Promise(() => undefined));
  const reabrir = async (rotulo: string, item: string) => {
    fireEvent.keyDown(screen.getByRole("button", { name: rotulo }), { key: "Enter" });
    return screen.findByRole("menuitem", { name: item });
  };

  it.each([
    ["Aprovar", { status: "needs_review" }],
    ["Arquivar", { status: "approved" }],
  ])("%s o material", async (item, extra) => {
    docs = [{ ...DOC, ...extra }];
    servidor.responder = semResposta;
    montar(<DocumentosPanel />);
    await escolherNoMenu("Ações para Política de troca", item);
    expect(await reabrir("Ações para Política de troca", item)).toHaveAttribute("aria-disabled", "true");
  });

  it("Voltar a usar o material arquivado", async () => {
    servidor.responder = semResposta;
    montar(<DocumentosPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver arquivados" }));
    await escolherNoMenu("Ações para Tabela antiga", "Voltar a usar");
    expect(await reabrir("Ações para Tabela antiga", "Voltar a usar")).toHaveAttribute("aria-disabled", "true");
  });

  it("Ignorar a pergunta sem resposta", async () => {
    fatos = [{ id: "p1", question: "Vocês entregam?", status: "open", created_at: "2026-11-20T12:00:00Z", context: null }];
    servidor.responder = (p) => (p.acao === "select" ? fatos : new Promise(() => undefined));
    montar(<PendenciasPanel />);
    await escolherNoMenu("Ações para a pergunta Vocês entregam?", "Ignorar");
    expect(await reabrir("Ações para a pergunta Vocês entregam?", "Ignorar")).toHaveAttribute("aria-disabled", "true");
  });
});

describe("a validade do fato", () => {
  const salvar = () => act(async () => { fireEvent.click(screen.getByTestId("fact-save")); });

  it("vale até 23h59 de Brasília do dia escolhido, e a edição mostra o mesmo dia", async () => {
    montar(<FatosPanel />);
    fireEvent.click(await screen.findByText(FATO.title));
    const campo = screen.getByLabelText("Válido até (opcional)");
    expect(campo).toHaveValue("");
    fireEvent.change(campo, { target: { value: "2026-12-31" } });
    expect(campo).toHaveValue("2026-12-31");
    await salvar();
    // Meia-noite de Brasília é 3h no horário do banco (UTC).
    expect(fatos[0].expires_at).toBe("2027-01-01T02:59:59.999Z");
    await waitFor(() => expect(screen.queryByTestId("fact-form")).toBeNull());
    fireEvent.click(screen.getByText(FATO.title));
    expect(screen.getByLabelText("Válido até (opcional)")).toHaveValue("2026-12-31");
  });

  it("digitar o ano não apaga o campo no meio", async () => {
    montar(<FatosPanel />);
    fireEvent.click(await screen.findByText(FATO.title));
    const campo = screen.getByLabelText("Válido até (opcional)");
    // O navegador manda o ano que já dá para ler: 0002, 0020, 0202, 2026.
    for (const dia of ["0002-12-31", "0020-12-31", "0202-12-31", "2026-12-31"]) {
      fireEvent.change(campo, { target: { value: dia } });
      expect(campo).toHaveValue(dia);
    }
  });

  it("o fato gravado do jeito antigo (20h59) ganha o dia inteiro ao salvar; sem data, segue sem", async () => {
    fatos = [{ ...FATO, expires_at: "2026-12-31T23:59:59+00:00" }, { ...FATO, id: "f2", title: "Sem validade" }];
    montar(<FatosPanel />);
    fireEvent.click(await screen.findByText(FATO.title));
    expect(screen.getByLabelText("Válido até (opcional)")).toHaveValue("2026-12-31");
    await salvar();
    expect(fatos[0].expires_at).toBe("2027-01-01T02:59:59.999Z");
    await waitFor(() => expect(screen.queryByTestId("fact-form")).toBeNull());
    fireEvent.click(screen.getByText("Sem validade"));
    await salvar();
    expect(fatos[1].expires_at).toBeNull();
  });
});

describe("o material arquivado tem volta", () => {
  it("Ver arquivados mostra só os arquivados; Voltar a usar devolve para a busca da IA", async () => {
    montar(<DocumentosPanel />);
    expect(await screen.findByText("Política de troca")).toBeInTheDocument();
    expect(screen.queryByText("Tabela antiga")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver arquivados" }));
    expect(await screen.findByText("Tabela antiga")).toBeInTheDocument();
    expect(screen.queryByText("Política de troca")).toBeNull();
    expect(screen.getByRole("heading", { name: "Materiais arquivados" })).toBeInTheDocument();

    await escolherNoMenu("Ações para Tabela antiga", "Voltar a usar");
    // A busca da IA pede os dois: o status e o is_active.
    expect(docs[1]).toMatchObject({ status: "approved", is_active: true });
    expect(await screen.findByText("Nenhum material arquivado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos materiais" }));
    expect(await screen.findByText("Tabela antiga")).toBeInTheDocument();
  });

  it("arquivar tira da busca, e o material aparece em Ver arquivados", async () => {
    montar(<DocumentosPanel />);
    // Os arquivados já foram vistos antes: a lista guardada não pode ficar velha.
    fireEvent.click(await screen.findByRole("button", { name: "Ver arquivados" }));
    await screen.findByText("Tabela antiga");
    fireEvent.click(screen.getByRole("button", { name: "Voltar aos materiais" }));
    await escolherNoMenu("Ações para Política de troca", "Arquivar");
    expect(docs[0]).toMatchObject({ status: "archived", is_active: false });
    fireEvent.click(screen.getByRole("button", { name: "Ver arquivados" }));
    expect(await screen.findByText("Política de troca")).toBeInTheDocument();
  });

  it("apagar um arquivado não sugere arquivar", async () => {
    montar(<DocumentosPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver arquivados" }));
    await escolherNoMenu("Ações para Tabela antiga", "Apagar");
    const pergunta = await screen.findByTestId("doc-apagar-confirmar");
    expect(pergunta).toHaveTextContent('"Tabela antiga" sai da base de vez.');
    expect(pergunta).not.toHaveTextContent("arquive");
  });

  it("enviar de novo um material arquivado volta a usar o que já estava na base, e a lista de uso aparece", async () => {
    // A RPC reconhece o mesmo conteúdo e devolve o antigo, como está.
    servidor.chamar = () => ({ ...docs[1] });
    montar(<DocumentosPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver arquivados" }));
    await screen.findByText("Tabela antiga");
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Tabela antiga" } });
    fireEvent.change(screen.getByTestId("doc-content"), { target: { value: "Preço antigo: R$ 10." } });
    fireEvent.click(screen.getByTestId("doc-save"));
    // A impressão digital do texto sai um pouco depois do toque.
    await waitFor(() => expect(docs[1]).toMatchObject({ status: "approved", is_active: true }));
    const lista = await screen.findByTestId("doc-list");
    await waitFor(() => expect(within(lista).getByText("Tabela antiga")).toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Materiais" })).toBeInTheDocument();
    expect(avisos.error).not.toHaveBeenCalled();
  });
});
