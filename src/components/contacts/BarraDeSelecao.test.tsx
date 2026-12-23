import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { Tag } from "@/hooks/useTags";
import { bloco, lerCss } from "@/test/css";
import { BarraDeSelecao } from "./BarraDeSelecao";

const { banco } = vi.hoisted(() => ({
  banco: { tags: [] as Tag[], marcar: vi.fn(), tirar: vi.fn(), excluir: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/hooks/useTags", () => ({ useTags: () => ({ data: banco.tags }) }));
vi.mock("@/hooks/useContatosEmLote", () => ({
  useMarcarComTag: () => ({ mutateAsync: banco.marcar, isPending: false }),
  useTirarTag: () => ({ mutateAsync: banco.tirar, isPending: false }),
  useExcluirContatos: () => ({ mutateAsync: banco.excluir, isPending: false }),
}));

const IDS = ["c1", "c2", "c3"];
function montar(props: Partial<Parameters<typeof BarraDeSelecao>[0]> = {}) {
  const aoLimpar = vi.fn();
  render(<BarraDeSelecao ids={IDS} aoLimpar={aoLimpar} aoCriarTag={vi.fn()} {...props} />);
  return aoLimpar;
}
const clicar = (testid: string) => act(async () => void fireEvent.click(screen.getByTestId(testid)));

beforeEach(() => {
  banco.tags = [{ id: "t1", name: "VIP", color: "#f00" }, { id: "t2", name: "Evento", color: "#0f0" }];
  banco.marcar.mockReset().mockResolvedValue(["c1", "c2"]);
  banco.tirar.mockReset().mockResolvedValue([]);
  banco.excluir.mockReset().mockImplementation(async (ids: string[]) => ids);
  for (const aviso of [toast.success, toast.error, toast.info]) vi.mocked(aviso).mockClear();
});

describe("BarraDeSelecao", () => {
  it("diz quantos estão marcados, e só oferece o que a pessoa pode", () => {
    montar();
    expect(screen.getByRole("status")).toHaveTextContent("3 marcados");
    expect(screen.queryByTestId("contatos-marcar-todos")).toBeNull();
    expect(screen.queryByTestId("contatos-passar")).toBeNull();
  });

  it("marcar todos, passar e desmarcar chamam a tela", async () => {
    const aoMarcarTodos = vi.fn();
    const aoPassar = vi.fn();
    const aoLimpar = montar({ aoMarcarTodos, aoPassar });
    for (const botao of ["contatos-marcar-todos", "contatos-passar", "contatos-desmarcar"]) await clicar(botao);
    for (const chamado of [aoMarcarTodos, aoPassar, aoLimpar]) expect(chamado).toHaveBeenCalledTimes(1);
  });

  it("a tag vai para todos, e o aviso desfaz só em quem não tinha", async () => {
    montar();
    await clicar("contatos-tag");
    await act(async () => void fireEvent.click(await screen.findByRole("button", { name: "VIP" })));
    expect(banco.marcar).toHaveBeenCalledWith({ ids: IDS, tag: "t1" });
    const [texto, opcoes] = vi.mocked(toast.success).mock.calls[0] as unknown as [string, { action: { label: string; onClick: () => void } }];
    expect(texto).toBe('Tag "VIP" em 2 contatos.');
    expect(opcoes.action.label).toBe("Desfazer");
    await act(async () => opcoes.action.onClick());
    expect(banco.tirar).toHaveBeenCalledWith({ ids: ["c1", "c2"], tag: "t1" });
  });

  it("todos já tinham a tag: diz isso, sem oferecer desfazer", async () => {
    banco.marcar.mockResolvedValue([]);
    montar();
    await clicar("contatos-tag");
    await act(async () => void fireEvent.click(await screen.findByRole("button", { name: "Evento" })));
    expect(toast.info).toHaveBeenCalledWith('Todos já tinham a tag "Evento".');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sem nenhuma tag, leva para criar uma", async () => {
    banco.tags = [];
    const aoCriarTag = vi.fn();
    montar({ aoCriarTag });
    await clicar("contatos-tag");
    expect(await screen.findByText("Nenhuma tag criada ainda.")).toBeInTheDocument();
    await clicar("contatos-criar-tag");
    expect(aoCriarTag).toHaveBeenCalled();
  });

  it("com a barra na tela, o balão da assistente espera: os dois moram no pé da tela", () => {
    montar();
    expect(screen.getByTestId("contatos-barra")).toHaveAttribute("data-barra-do-pe");
    const convite = lerCss("components/assistente/ConviteDoCanto.module.css");
    expect(bloco(convite, ":root:has([data-barra-do-pe]) .convite")).toContain("display: none");
  });

  it("excluir pede confirmação, e as linhas que somem são o retorno", async () => {
    const aoLimpar = montar();
    await clicar("contatos-excluir");
    const janela = await screen.findByRole("alertdialog");
    expect(within(janela).getByRole("heading", { name: "Excluir 3 contatos?" })).toBeInTheDocument();
    expect(banco.excluir).not.toHaveBeenCalled();
    await clicar("contatos-excluir-sim");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(banco.excluir).toHaveBeenCalledWith(IDS);
    expect(aoLimpar).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("se algum ficou, diz quantos saíram", async () => {
    banco.excluir.mockResolvedValue(["c1"]);
    montar();
    await clicar("contatos-excluir");
    await clicar("contatos-excluir-sim");
    expect(toast.error).toHaveBeenCalledWith("1 de 3 contatos saíram. Confira a lista antes de tentar de novo.");
  });

  it("o erro avisa, e a marcação continua", async () => {
    banco.excluir.mockRejectedValue(new Error("fetch failed"));
    const aoLimpar = montar();
    await clicar("contatos-excluir");
    await clicar("contatos-excluir-sim");
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(aoLimpar).not.toHaveBeenCalled();
  });
});
