import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { MSG_VALOR_NAO_ENTENDIDO } from "@/lib/valor";
import { DealProductsSection } from "./DealProductsSection";

const { banco } = vi.hoisted(() => ({
  banco: { itens: [] as unknown[], somar: vi.fn(), editar: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/ui/select", () => import("@/test/selectDeTeste"));
vi.mock("@/hooks/useProducts", () => ({
  useActiveProducts: () => ({ data: [{ id: "p1", name: "Consultoria", price: 200, currency: "BRL" }] }),
}));
vi.mock("@/hooks/useDealProducts", () => ({
  useDealProducts: () => ({ data: banco.itens, isLoading: false }),
  useAddDealProduct: () => ({ mutateAsync: banco.somar, isPending: false }),
  useUpdateDealProduct: () => ({ mutateAsync: banco.editar, isPending: false }),
  useRemoveDealProduct: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const ITEM = {
  id: "i1", product_id: "p1", quantity: 2, unit_price: 200, total_price: 400, billing: "one_time",
  product: { id: "p1", name: "Consultoria", currency: "BRL", billing: "one_time" },
};

beforeEach(() => {
  banco.itens = [];
  banco.somar.mockReset().mockResolvedValue(undefined);
  banco.editar.mockReset().mockResolvedValue(undefined);
  vi.mocked(toast.error).mockClear();
});

const montar = () => render(<DealProductsSection dealId="d1" currency="BRL" />);
const qtd = () => screen.getByTestId("deal-product-qty") as HTMLInputElement;
const escolher = () => fireEvent.change(screen.getByTestId("deal-product-select"), { target: { value: "p1" } });

describe("DealProductsSection: a quantidade", () => {
  it("ao adicionar, \"1.500\" são mil e quinhentas unidades, não uma e meia", async () => {
    montar();
    escolher();
    fireEvent.change(qtd(), { target: { value: "1.500" } });
    fireEvent.click(screen.getByTestId("deal-product-add"));
    await waitFor(() => expect(banco.somar).toHaveBeenCalled());
    expect(banco.somar.mock.calls[0][0]).toMatchObject({ dealId: "d1", productId: "p1", quantity: 1500, unitPrice: 200 });
  });

  it("vazia continua valendo 1", async () => {
    montar();
    escolher();
    fireEvent.change(qtd(), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("deal-product-add"));
    await waitFor(() => expect(banco.somar.mock.calls[0]?.[0]).toMatchObject({ quantity: 1 }));
  });

  it("o que não dá para entender não adiciona, e o erro fica no campo", () => {
    montar();
    escolher();
    fireEvent.change(qtd(), { target: { value: "duas" } });
    fireEvent.click(screen.getByTestId("deal-product-add"));
    expect(qtd()).toHaveAccessibleDescription(MSG_VALOR_NAO_ENTENDIDO);
    expect(banco.somar).not.toHaveBeenCalled();
    fireEvent.change(qtd(), { target: { value: "2" } });
    expect(qtd()).not.toHaveAttribute("aria-invalid");
  });

  it("no item da lista: grava ao sair, só se mudou, e não grava o que não entendeu", async () => {
    banco.itens = [ITEM];
    montar();
    const campo = screen.getByLabelText("Quantidade de Consultoria") as HTMLInputElement;
    expect(campo.value).toBe("2");
    fireEvent.blur(campo);
    expect(banco.editar).not.toHaveBeenCalled();

    fireEvent.change(campo, { target: { value: "x" } });
    fireEvent.blur(campo);
    expect(campo).toHaveAccessibleDescription(MSG_VALOR_NAO_ENTENDIDO);
    expect(banco.editar).not.toHaveBeenCalled();

    fireEvent.change(campo, { target: { value: "1.500" } });
    fireEvent.blur(campo);
    await waitFor(() => expect(banco.editar).toHaveBeenCalledWith({ id: "i1", dealId: "d1", quantity: 1500 }));
  });
});
