import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { entrarComo } from "@/test/alcanceDeTeste";
import { FicarComOCliente } from "./FicarComOCliente";

const { ficar } = vi.hoisted(() => ({ ficar: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useMeuAlcance", () => import("@/test/alcanceDeTeste"));
vi.mock("@/hooks/useListaDeContatos", () => ({ useFicarComOContato: () => ({ mutateAsync: ficar, isPending: false }) }));

const botao = () => screen.queryByTestId("ficar-com-o-cliente");

beforeEach(() => {
  entrarComo("vendedorComFila");
  ficar.mockReset().mockResolvedValue(undefined);
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("FicarComOCliente", () => {
  it("o vendedor fica com o cliente que não é de ninguém", async () => {
    render(<FicarComOCliente contato={{ id: "c1", owner_id: null }} />);
    await act(async () => void fireEvent.click(botao()!));
    expect(ficar).toHaveBeenCalledWith({ contato: "c1", eu: "u1" });
    expect(toast.success).toHaveBeenCalledWith("Este cliente agora é seu.");
  });

  it("quem perdeu a corrida fica sabendo", async () => {
    ficar.mockRejectedValue(new Error("Outra pessoa já ficou com este cliente."));
    render(<FicarComOCliente contato={{ id: "c1", owner_id: null }} />);
    await act(async () => void fireEvent.click(botao()!));
    expect(toast.error).toHaveBeenCalledWith("Outra pessoa já ficou com este cliente.");
  });

  it("não aparece no cliente que já tem dono", () => {
    render(<FicarComOCliente contato={{ id: "c1", owner_id: "u2" }} />);
    expect(botao()).toBeNull();
  });

  it.each(["admin", "gerente"] as const)("não aparece para o %s, que escolhe a pessoa no Editar", (papel) => {
    entrarComo(papel);
    render(<FicarComOCliente contato={{ id: "c1", owner_id: null }} />);
    expect(botao()).toBeNull();
  });
});
