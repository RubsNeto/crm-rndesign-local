// O cartão que liga o My Dashboard e o Gestor de Tráfego, com o banco de mentira por baixo dos hooks de verdade.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { quandoComHora } from "@/lib/format";
import { CARTAO_DAS_SOLUCOES, CONECTAR_NO_PAINEL } from "@/lib/marca";
import { servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";
import { SolucoesDaMarca } from "./SolucoesDaMarca";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const URL_DO_GESTOR = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/integracoes-entrada/tk-1";
const LIDO = "2026-12-22T10:31:00Z";
const DESTINO = {
  id: "d1", org_id: "org-1", name: "Gestor de Tráfego", url: URL_DO_GESTOR, events: ["deal.won"], secret: "segredo-do-crm-123",
  headers: null, is_active: true, format: "flowcrm", recipe: null, consecutive_failures: 0, last_success_at: null as string | null,
  last_failure_at: null, created_at: LIDO, updated_at: LIDO, created_by: null,
};
const FUNIS = [{ id: "funil-1", name: "Funil comercial" }, { id: "funil-2", name: "Pós-venda" }];

/** O banco: o que a tela grava muda o que ela lê em seguida. */
const banco = {
  feed: null as { api_key_last4: string; last_read_at: string | null } | null,
  destinos: [] as (typeof DESTINO)[],
  falha: null as string | null,
};

function responder(p: PedidoDeTeste): unknown {
  if (banco.falha === p.tabela) return new Error("Failed to fetch");
  if (p.tabela === "subido_feed_settings") return banco.feed ? [banco.feed] : [];
  if (p.tabela === "pipelines") return FUNIS;
  if (p.tabela !== "webhook_endpoints") return [];
  if (p.acao === "insert") banco.destinos = [{ ...DESTINO, ...(p.dados as object) }];
  if (p.acao === "delete") banco.destinos = [];
  return banco.destinos;
}

function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={cliente}><SolucoesDaMarca abrirPorPadrao /></QueryClientProvider>);
}

const cartao = () => within(screen.getByTestId("integration-solucoes"));
const painel = () => within(screen.getByTestId("solucoes-painel"));
const gestor = () => within(screen.getByTestId("solucoes-gestor"));

beforeEach(() => {
  servidor.zerar();
  servidor.responder = responder;
  Object.assign(banco, { feed: null, destinos: [], falha: null });
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.error).mockReset();
});

describe("o cartão das soluções da marca", () => {
  it("leva o nome que elas mandam procurar, e diz que nenhuma está ligada", async () => {
    montar();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(`${CARTAO_DAS_SOLUCOES}: My Dashboard e Gestor de Tráfego`);
    expect(await cartao().findByText("Nenhuma ligada")).toBeInTheDocument();
    expect(await screen.findByTestId("solucoes-painel-gerar")).toBeInTheDocument();
    expect(await screen.findByTestId("solucoes-gestor-url")).toBeInTheDocument();
  });

  // Gerar o código ou colar o endereço é metade: dizer "ligado" aí faria a pessoa fechar a tela.
  it.each([
    ["o código sem uso", null, [], "Falta terminar de ligar"],
    ["o Gestor sem nenhum envio", undefined, [DESTINO], "Falta terminar de ligar"],
    ["o painel que já leu", LIDO, [], "My Dashboard ligado"],
    ["o Gestor que já recebeu", undefined, [{ ...DESTINO, last_success_at: LIDO }], "Gestor de Tráfego ligado"],
    ["as duas conversando", LIDO, [{ ...DESTINO, last_success_at: LIDO }], "As duas ligadas"],
    ["o Gestor recusando", LIDO, [{ ...DESTINO, last_success_at: LIDO, consecutive_failures: 2 }], "O Gestor de Tráfego recusou o último envio"],
    ["o Gestor desativado em Webhooks", undefined, [{ ...DESTINO, is_active: false, consecutive_failures: 2 }], "Nenhuma ligada"],
  ] as const)("o resumo: %s", async (_caso, lida, destinos, rotulo) => {
    banco.feed = lida === undefined ? null : { api_key_last4: "9f2c", last_read_at: lida };
    banco.destinos = [...destinos];
    montar();
    expect(await cartao().findByText(rotulo)).toBeInTheDocument();
  });
});

describe("o My Dashboard", () => {
  it("gera o código na hora, diz onde colar e só aparece ligado depois da primeira leitura", async () => {
    servidor.chamar = (nome) => {
      if (nome === "gerar_chave_do_painel") banco.feed = { api_key_last4: "9f2c", last_read_at: null };
      return "feed_abc";
    };
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-painel-gerar"));
    const codigo = await screen.findByTestId("solucoes-painel-codigo");
    expect((codigo as HTMLInputElement).value).toMatch(/^subido1\./);
    expect(painel().getByText(`Copie agora: ele não aparece de novo. No My Dashboard, abra Nova fonte › ${CONECTAR_NO_PAINEL} e cole.`)).toBeInTheDocument();
    expect(painel().getByText("Falta colar o código no My Dashboard")).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("a falha ao gerar avisa, e o botão continua ali", async () => {
    servidor.chamar = () => new Error("Failed to fetch");
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-painel-gerar"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("solucoes-painel-gerar")).toBeInTheDocument();
    expect(screen.queryByTestId("solucoes-painel-codigo")).toBeNull();
  });

  it("ligado, mostra a última leitura; o código não volta a aparecer", async () => {
    banco.feed = { api_key_last4: "9f2c", last_read_at: LIDO };
    montar();
    expect(await painel().findByText(`Ligado. Última leitura: ${quandoComHora(LIDO)}`)).toBeInTheDocument();
    expect(screen.queryByTestId("solucoes-painel-codigo")).toBeNull();
  });

  it("gerar outro pergunta antes: o painel ligado para na hora", async () => {
    banco.feed = { api_key_last4: "9f2c", last_read_at: LIDO };
    servidor.chamar = () => "feed_outra";
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-painel-trocar"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("O código de hoje para de valer na hora");
    expect(servidor.chamadas).toEqual([]);
    fireEvent.click(screen.getByTestId("solucoes-painel-confirmar-sim"));
    expect(await screen.findByTestId("solucoes-painel-codigo")).toBeInTheDocument();
  });

  it("desligar pergunta antes; se falhar, avisa e a pergunta fica aberta", async () => {
    banco.feed = { api_key_last4: "9f2c", last_read_at: LIDO };
    servidor.chamar = () => new Error("Failed to fetch");
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-painel-desligar"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Desligar o My Dashboard?");
    fireEvent.click(screen.getByTestId("solucoes-painel-confirmar-sim"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    servidor.chamar = () => { banco.feed = null; return null; };
    fireEvent.click(screen.getByTestId("solucoes-painel-confirmar-sim"));
    expect(await screen.findByTestId("solucoes-painel-gerar")).toBeInTheDocument();
  });

  it("sem conseguir ler, não diz que está desligado", async () => {
    banco.falha = "subido_feed_settings";
    montar();
    expect(await painel().findByText("Não foi possível conferir o My Dashboard")).toBeInTheDocument();
    expect(screen.queryByTestId("solucoes-painel-gerar")).toBeNull();
    banco.falha = null;
    fireEvent.click(painel().getByRole("button", { name: /Tentar de novo/ }));
    expect(await screen.findByTestId("solucoes-painel-gerar")).toBeInTheDocument();
  });
});

describe("o Gestor de Tráfego", () => {
  const colar = async (url: string) => {
    fireEvent.change(await screen.findByTestId("solucoes-gestor-url"), { target: { value: url } });
    fireEvent.click(screen.getByTestId("solucoes-gestor-ligar"));
  };

  it("endereço de outro lugar é recusado ali mesmo, sem gravar nada", async () => {
    montar();
    await colar("https://n8n.empresa.com/webhook/crm");
    expect(await gestor().findByText("Este não é o endereço do Gestor. Copie a URL de entrada de lá, inteira.")).toBeInTheDocument();
    expect(servidor.gravados("webhook_endpoints")).toEqual([]);
  });

  it("o endereço dele cria o destino com os cinco eventos e abre o que falta fazer lá", async () => {
    montar();
    await colar(URL_DO_GESTOR);
    expect(await gestor().findByText("Faltam os passos no Gestor")).toBeInTheDocument();
    expect(servidor.gravados("webhook_endpoints")).toEqual([expect.objectContaining({
      org_id: "org-1", name: "Gestor de Tráfego", url: URL_DO_GESTOR, format: "flowcrm", is_active: true,
      events: ["deal.created", "deal.stage_changed", "deal.won", "deal.lost", "deal.updated"],
    })]);
    // O segredo e o id de cada funil, que só aparece aqui.
    expect(gestor().getByTestId("webhook-segredo")).toHaveTextContent("segred••••••");
    const ids = await gestor().findByRole("list", { name: "Id de cada funil" });
    expect(await within(ids).findByText("Pós-venda")).toBeInTheDocument();
    expect([...ids.querySelectorAll("code")].map((c) => c.textContent)).toEqual(["funil-1", "funil-2"]);
    // Trocar o segredo pararia as entregas: fica em Webhooks, com a explicação dele.
    expect(gestor().queryByTestId("webhook-trocar-segredo")).toBeNull();
  });

  it("copia o id do funil", async () => {
    const copiado: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { copiado.push(t); } } });
    banco.destinos = [DESTINO];
    montar();
    fireEvent.click(await gestor().findByRole("button", { name: "Copiar o id do funil Pós-venda" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Id do funil Pós-venda copiado."));
    expect(copiado).toEqual(["funil-2"]);
  });

  it("o teste recusado diz o que fazer no Gestor", async () => {
    banco.destinos = [DESTINO];
    servidor.chamar = () => new Error("O destino respondeu HTTP 503");
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-gestor-testar"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("O Gestor ainda não tem o segredo. Cole lá e teste de novo."));
    expect(servidor.chamadas).toEqual([["webhook-dispatcher", { action: "test", endpoint_id: "d1" }]]);
  });

  it("o teste que passa não esconde o passo dos funis; quem volta depois os encontra recolhidos", async () => {
    banco.destinos = [DESTINO];
    servidor.chamar = () => {
      banco.destinos = [{ ...DESTINO, last_success_at: LIDO }];
      return { ok: true, status_code: 200 };
    };
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-gestor-testar"));
    expect(await gestor().findByText(`Ligado. Último envio: ${quandoComHora(LIDO)}`)).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("O Gestor recebeu o teste.");
    expect(gestor().getByRole("list", { name: "Id de cada funil" })).toBeInTheDocument();
    expect(gestor().queryByText("Segredo e id dos funis")).toBeNull();
  });

  it("quem já está ligado abre os passos só se quiser", async () => {
    banco.destinos = [{ ...DESTINO, last_success_at: LIDO }];
    montar();
    const passos = (await gestor().findByText("Segredo e id dos funis")).closest("details")!;
    expect(passos).not.toHaveAttribute("open");
    expect(within(passos).getByTestId("webhook-segredo")).toBeInTheDocument();
    expect(within(passos).getByRole("list", { name: "Id de cada funil", hidden: true })).toBeInTheDocument();
  });

  it("desligar pergunta antes e apaga o destino", async () => {
    banco.destinos = [DESTINO];
    montar();
    fireEvent.click(await screen.findByTestId("solucoes-gestor-desligar"));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("O que o Gestor já recebeu continua com ele.");
    expect(banco.destinos).toHaveLength(1);
    fireEvent.click(screen.getByTestId("solucoes-gestor-confirmar-sim"));
    expect(await screen.findByTestId("solucoes-gestor-url")).toBeInTheDocument();
  });

  it("dois Gestores ligados: cada um com o nome e a própria situação", async () => {
    banco.destinos = [{ ...DESTINO, name: "Agência A", last_success_at: LIDO }, { ...DESTINO, id: "d2", name: "Agência B", url: `${URL_DO_GESTOR}b` }];
    montar();
    expect(await gestor().findByText("Agência A")).toBeInTheDocument();
    expect(gestor().getByText("Agência B")).toBeInTheDocument();
    expect(gestor().getByText("Faltam os passos no Gestor")).toBeInTheDocument();
    expect(gestor().getAllByTestId("solucoes-gestor-ligado")).toHaveLength(2);
  });
});
