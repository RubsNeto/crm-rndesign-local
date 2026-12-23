import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

const banco = vi.hoisted(() => ({ agendadas: [] as unknown[], cancelar: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/hooks/useScheduledMessages", () => ({
  useScheduledMessages: () => ({ data: banco.agendadas }),
  useCancelScheduledMessage: () => ({ mutateAsync: banco.cancelar, isPending: false }),
}));

import { Agendadas } from "./Agendadas";

/** O que está programado para o contato, no fim da conversa. */
const agendada = (id: string, status: string) => ({ id, status, scheduled_at: "2026-12-23T12:00:00Z", message: `texto ${id}` });
const naTela = () => screen.queryAllByTestId("mensagem-agendada");
const montar = (jaNaConversa: string[] = []) => render(<Agendadas contatoId="ct1" jaNaConversa={new Set(jaNaConversa)} />);

beforeEach(() => {
  banco.agendadas = [];
  banco.cancelar.mockReset().mockResolvedValue(undefined);
  vi.mocked(toast.error).mockReset();
});

describe("Agendadas", () => {
  it("mostra só o que ainda vai sair: a enviada, a cancelada e a que falhou já têm o lugar delas", () => {
    banco.agendadas = ["pending", "sending", "sent", "cancelled", "failed"].map((s) => agendada(s, s));
    montar();
    expect(naTela().map((el) => el.textContent)).toEqual([
      expect.stringMatching(/^Agendada para .*09:00.*texto pendingCancelar envio$/),
      "Enviando agoratexto sending",
    ]);
  });

  it("a que começou a sair não pode mais ser cancelada", () => {
    banco.agendadas = [agendada("a1", "sending")];
    montar();
    expect(within(naTela()[0]).queryByRole("button")).toBeNull();
  });

  it("a que já virou mensagem na conversa não aparece duas vezes", () => {
    banco.agendadas = [agendada("a1", "sending"), agendada("a2", "pending")];
    montar(["a1"]);
    expect(naTela()).toHaveLength(1);
    expect(naTela()[0]).toHaveTextContent("texto a2");
  });

  it("se não der para cancelar, avisa", async () => {
    banco.agendadas = [agendada("a1", "pending")];
    banco.cancelar.mockRejectedValue(new TypeError("Failed to fetch"));
    montar();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Cancelar envio" })));
    expect(banco.cancelar).toHaveBeenCalledWith({ id: "a1", contactId: "ct1" });
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
