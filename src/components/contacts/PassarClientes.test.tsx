import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { FiltroDeContatos } from "@/hooks/useListaDeContatos";
import { entrarComo } from "@/test/alcanceDeTeste";
import { porNaEquipe } from "@/test/equipeDeTeste";
import { PassarClientes } from "./PassarClientes";

const { banco } = vi.hoisted(() => ({
  banco: {
    ids: undefined as string[] | undefined, isFetching: false, isError: false,
    ler: vi.fn(), passar: vi.fn(), refetch: vi.fn(),
  },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useOrgMembers", () => import("@/test/equipeDeTeste"));
vi.mock("@/hooks/useListaDeContatos", () => ({
  SEM_RESPONSAVEL: "sem",
  useIdsDaLista: (filtro: FiltroDeContatos, ligado: boolean) => {
    banco.ler(filtro, ligado);
    return { data: banco.ids, isFetching: banco.isFetching, isError: banco.isError, refetch: banco.refetch };
  },
  usePassarContatos: () => ({ mutateAsync: banco.passar, isPending: false }),
}));

const FILTRO: FiltroDeContatos = { busca: "", status: "lead", responsavel: null, ordem: "recentes" };

function abrir(aberto = true, filtro = FILTRO) {
  const aoFechar = vi.fn();
  render(<PassarClientes aberto={aberto} aoFechar={aoFechar} filtro={filtro} />);
  return aoFechar;
}
const destinos = () => within(para()).getAllByRole("option").map((o) => o.textContent);
const para = () => screen.getByRole("combobox", { name: "Quem fica com eles" });
const confirmar = () => screen.getByTestId("passar-confirmar");
async function passarPara(id: string) {
  fireEvent.change(para(), { target: { value: id } });
  await act(async () => void fireEvent.click(confirmar()));
}

beforeEach(() => {
  entrarComo("gerente");
  porNaEquipe({ id: "u2", full_name: "Lia" }, { id: "u1", full_name: "Rui" });
  Object.assign(banco, { ids: ["a", "b", "c"], isFetching: false, isError: false });
  banco.ler.mockClear();
  banco.refetch.mockClear();
  banco.passar.mockReset().mockResolvedValue(3);
  for (const aviso of [toast.success, toast.error, toast.info]) vi.mocked(aviso).mockClear();
});

describe("PassarClientes", () => {
  it("diz quantos vão, os da lista filtrada, e para quem podem ir", () => {
    abrir();
    expect(screen.getByRole("heading", { name: "Passar 3 clientes" })).toBeInTheDocument();
    expect(destinos()).toEqual(["Rui (você)", "Lia", "Ninguém por enquanto"]);
    expect(banco.ler).toHaveBeenLastCalledWith(FILTRO, true);
  });

  it("quem já está no filtro não é destino: nem a pessoa, nem \"ninguém\" para os sem responsável", () => {
    abrir(true, { ...FILTRO, responsavel: "u2" });
    expect(destinos()).toEqual(["Rui (você)", "Ninguém por enquanto"]);
    cleanup();
    abrir(true, { ...FILTRO, responsavel: "sem" });
    expect(destinos()).toEqual(["Rui (você)", "Lia"]);
  });

  it("fechada, não lê a lista", () => {
    abrir(false);
    expect(banco.ler).toHaveBeenLastCalledWith(FILTRO, false);
  });

  it("passa todos de uma vez, avisa e fecha", async () => {
    const aoFechar = abrir();
    await passarPara("u2");
    expect(banco.passar).toHaveBeenCalledWith({ ids: ["a", "b", "c"], para: "u2" });
    expect(toast.success).toHaveBeenCalledWith("3 clientes agora com Lia.");
    expect(aoFechar).toHaveBeenCalled();
  });

  it("com contatos marcados, vão só eles: não lê a lista, não fala em filtro e avisa a tela", async () => {
    banco.passar.mockResolvedValue(2);
    const aoPassar = vi.fn();
    render(<PassarClientes aberto aoFechar={vi.fn()} filtro={FILTRO} marcados={["x", "y"]} aoPassar={aoPassar} />);
    expect(banco.ler).toHaveBeenLastCalledWith(FILTRO, false);
    expect(screen.getByRole("heading", { name: "Passar 2 clientes" })).toBeInTheDocument();
    expect(screen.getByTestId("passar-clientes")).not.toHaveTextContent("filtros");
    expect(aoPassar).not.toHaveBeenCalled();
    await passarPara("u2");
    expect(banco.passar).toHaveBeenCalledWith({ ids: ["x", "y"], para: "u2" });
    expect(aoPassar).toHaveBeenCalled();
  });

  it("se não deu para passar, os marcados continuam marcados", async () => {
    banco.passar.mockRejectedValue(new Error("Escolha uma pessoa ativa da equipe."));
    const aoPassar = vi.fn();
    render(<PassarClientes aberto aoFechar={vi.fn()} filtro={FILTRO} marcados={["x"]} aoPassar={aoPassar} />);
    await passarPara("u2");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(aoPassar).not.toHaveBeenCalled();
  });

  it("para ninguém: ficam sem responsável", async () => {
    abrir();
    await passarPara("ninguem");
    expect(banco.passar).toHaveBeenCalledWith({ ids: ["a", "b", "c"], para: null });
    expect(toast.success).toHaveBeenCalledWith("3 clientes sem responsável.");
  });

  it("o aviso conta quem mudou de verdade: quem já era da pessoa não entra", async () => {
    banco.passar.mockResolvedValue(1);
    abrir();
    await passarPara("u2");
    expect(toast.success).toHaveBeenCalledWith("1 cliente agora com Lia.");
  });

  it("se todos já eram dela, diz isso em vez de \"0 clientes\"", async () => {
    banco.passar.mockResolvedValue(0);
    abrir();
    await passarPara("u2");
    expect(toast.info).toHaveBeenCalledWith("Esses clientes já estão com Lia.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("não passa antes de escolher a pessoa nem enquanto conta", () => {
    banco.isFetching = true;
    abrir();
    expect(screen.getByRole("heading", { name: "Passar clientes" })).toBeInTheDocument();
    fireEvent.change(para(), { target: { value: "u2" } });
    expect(confirmar()).toBeDisabled();
  });

  it("se a contagem falha, oferece tentar de novo e não deixa passar às cegas", () => {
    banco.ids = undefined;
    banco.isError = true;
    abrir();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(confirmar()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(banco.refetch).toHaveBeenCalled();
  });

  it("o erro do banco aparece como ele foi escrito, e a janela fica aberta", async () => {
    banco.passar.mockRejectedValue(new Error("Escolha uma pessoa ativa da equipe."));
    const aoFechar = abrir();
    await passarPara("u2");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Escolha uma pessoa ativa da equipe."));
    expect(aoFechar).not.toHaveBeenCalled();
  });
});
