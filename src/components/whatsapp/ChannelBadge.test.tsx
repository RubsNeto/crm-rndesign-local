import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CANAL } from "@/lib/marca";
import { ChannelBadge, channelMeta } from "./ChannelBadge";

/** O que aparece no lugar do ícone: o logo do canal (Subido) ou o desenho genérico (Viver de IA). */
const desenho = (raiz: Element) => raiz.querySelector("[data-logo]")?.getAttribute("data-logo") ?? "genérico";
const esperado = (canal: string) => (CANAL === "subido" ? canal : "genérico");

describe("ChannelBadge", () => {
  it("só o ícone: a imagem tem o nome do canal uma vez só", () => {
    const { container } = render(<ChannelBadge channel="telegram" />);
    expect(screen.getAllByRole("img", { name: "Telegram" })).toHaveLength(1);
    expect(container.querySelector("svg, img")).not.toBeNull();
    expect(desenho(container)).toBe(esperado("telegram"));
  });

  it("quem pega só o Icon do canal recebe o mesmo desenho, no tamanho pedido", () => {
    const { Icon } = channelMeta("whatsapp");
    const { container } = render(<Icon size={18} strokeWidth={1.5} />);
    expect(desenho(container)).toBe(esperado("whatsapp"));
    expect(container.querySelector("svg")).toHaveAttribute("width", "18");
  });

  it("canal que a tela não conhece aparece com o próprio nome e o desenho genérico", () => {
    const { container } = render(<ChannelBadge channel="signal" showLabel />);
    expect(screen.getByText("Signal")).toBeInTheDocument();
    expect(desenho(container)).toBe("genérico");
  });
});
