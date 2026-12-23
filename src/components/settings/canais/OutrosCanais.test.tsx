// Configurações › Canais › Outros canais: a lista das plataformas do Zernio num
// cartão do kit, o estado com o `Estado` e o Conectar à vista.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { OutrosCanais } from "./OutrosCanais";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const banco = vi.hoisted(() => ({ temZernio: true, conectadas: ["instagram"], conectar: vi.fn() }));

vi.mock("@/hooks/useWhatsAppConfig", () => ({
  useWhatsAppSetup: () => ({ data: { zernio: banco.temZernio ? { id: "z1" } : null, contas: [] } }),
}));
vi.mock("@/hooks/useZernioConfig", () => ({
  useZernioAccounts: () => ({
    data: banco.conectadas.map((platform) => ({ platform, isActive: true, needsReconnection: false })), isFetching: false, refetch: vi.fn(),
  }),
  useConnectZernioChannel: () => ({ mutateAsync: banco.conectar, isPending: false }),
}));

beforeEach(() => {
  banco.temZernio = true;
  banco.conectadas = ["instagram"];
  banco.conectar.mockReset().mockResolvedValue("https://zernio.exemplo/autorizar");
  vi.spyOn(window, "open").mockImplementation(() => null);
});

describe("Outros canais", () => {
  it("o conectado mostra o Estado de sucesso; o resto, o Conectar", () => {
    render(<OutrosCanais />);
    const lista = screen.getByRole("list", { name: "Outros canais" });
    const instagram = within(lista).getByTestId("canal-zernio-instagram");
    expect(instagram).toHaveTextContent("Conectado");
    expect(instagram.querySelector("[data-tom]")).toHaveAttribute("data-tom", "sucesso");
    expect(within(lista).getByTestId("canal-zernio-facebook")).toHaveTextContent("Conectar");
    expect(screen.getByTestId("canais-outros").textContent).not.toMatch(/OAuth|inbox/i);
    // Sem mensagem direta, nunca ficariam "Conectado": a pessoa conectaria de novo, sem fim.
    expect(within(lista).queryByText(/YouTube|Threads/)).toBeNull();
  });

  it("Telegram e Bluesky não têm login no Zernio: só aparecem quando já estão conectados", () => {
    const { unmount } = render(<OutrosCanais />);
    expect(screen.queryByText(/Telegram|Bluesky/)).toBeNull();
    unmount();
    banco.conectadas = ["telegram"];
    render(<OutrosCanais />);
    expect(screen.getByTestId("canal-zernio-telegram")).toHaveTextContent("Conectado");
    expect(screen.queryByRole("button", { name: /Telegram/ })).toBeNull();
  });

  it("Conectar abre a autorização em outra aba e explica o próximo passo", async () => {
    render(<OutrosCanais />);
    fireEvent.click(screen.getByRole("button", { name: "Conectar o Facebook" }));
    await waitFor(() => expect(banco.conectar).toHaveBeenCalledWith("facebook"));
    expect(window.open).toHaveBeenCalledWith("https://zernio.exemplo/autorizar", "_blank", "noopener,noreferrer");
    expect(toast.info).toHaveBeenCalled();
  });

  it("sem o Zernio, o aviso diz onde conectar", () => {
    banco.temZernio = false;
    render(<OutrosCanais />);
    expect(screen.getByRole("status")).toHaveTextContent("Adicionar canal");
    expect(screen.queryByRole("list")).toBeNull();
  });
});
