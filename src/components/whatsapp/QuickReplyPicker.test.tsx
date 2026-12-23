import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuickReplyPicker, type QuickReplyPickerHandle } from "./QuickReplyPicker";

const respostas = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, shortcut: `oi${i}`, message: `Resposta ${i}`, is_active: true }));
vi.mock("@/hooks/useQuickReplies", async (original) => ({
  ...(await original<typeof import("@/hooks/useQuickReplies")>()),
  useQuickReplies: () => ({ data: respostas }),
}));

const rolarTudo = vi.fn();

/** O jsdom não mede nada: cada item com 40 px, numa lista de 120. */
function medir() {
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 40 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 120 });
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("role") === "option" ? 30 + [...this.parentElement!.children].indexOf(this) * 40 : 30;
    },
  });
}

beforeEach(() => {
  rolarTudo.mockClear();
  Element.prototype.scrollIntoView = rolarTudo;
  medir();
});

describe("QuickReplyPicker", () => {
  it("as setas rolam só a lista, e não a conversa em volta", () => {
    let teclado: QuickReplyPickerHandle | null = null;
    render(<QuickReplyPicker busca="" onSelect={() => {}} onRegister={(h) => { teclado = h; }} />);
    const lista = screen.getByRole("listbox", { name: "Respostas rápidas" });
    const seta = (key: string) => act(() => { teclado!.handleKey({ key } as never); });

    for (let i = 0; i < 4; i++) seta("ArrowDown");
    expect(screen.getAllByRole("option")[4]).toHaveAttribute("aria-selected", "true");
    // O quinto item termina em 200: a lista de 120 rola 80.
    expect(lista.scrollTop).toBe(80);

    for (let i = 0; i < 4; i++) seta("ArrowUp");
    expect(lista.scrollTop).toBe(0);
    expect(rolarTudo).not.toHaveBeenCalled();
  });
});
