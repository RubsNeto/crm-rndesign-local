import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationBell } from "./NotificationBell";

const { lida, todasLidas, toast, avisos } = vi.hoisted(() => ({
  lida: vi.fn(), todasLidas: vi.fn(), toast: { error: vi.fn() }, avisos: { data: [] as Record<string, unknown>[] },
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ data: avisos.data, isLoading: false, error: null }),
  useMarkNotificationRead: () => ({ mutate: lida }),
  useMarkAllNotificationsRead: () => ({ mutate: todasLidas, isPending: false }),
}));

const aviso = (id: string, title: string, entity_type: string | null, entity_id: string | null) =>
  ({ id, title, body: null, entity_type, entity_id, is_read: false, created_at: new Date().toISOString() });

function Endereco() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

const abrir = () => {
  render(<MemoryRouter initialEntries={["/dashboard"]}><NotificationBell /><Endereco /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /Notificações/ }));
};

beforeEach(() => {
  lida.mockReset();
  todasLidas.mockReset();
  toast.error.mockReset();
});

describe("sino", () => {
  it("o aviso de uma conversa abre a conversa", () => {
    avisos.data = [aviso("a1", "Marina espera resposta", "conversation", "conv-1")];
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /Marina espera resposta/ }));
    expect(lida).toHaveBeenCalledWith("a1", expect.anything());
    expect(screen.getByRole("status")).toHaveTextContent("/whatsapp?conversa=conv-1");
  });

  it("a conexão que caiu leva aos Canais, e o aviso sem destino só é marcado como lido", () => {
    avisos.data = [aviso("a1", "O WhatsApp caiu", "channel_account", "ca-1"), aviso("a2", "Bem-vindo", null, null)];
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /Bem-vindo/ }));
    expect(lida).toHaveBeenCalledWith("a2", expect.anything());
    expect(screen.getByRole("status")).toHaveTextContent("/dashboard");
    fireEvent.click(screen.getByRole("button", { name: /O WhatsApp caiu/ }));
    expect(screen.getByRole("status")).toHaveTextContent("/settings/canais");
  });

  it("o aviso de mais de uma semana mostra o dia de Brasília, em qualquer fuso (VEN-31)", () => {
    const fuso = process.env.TZ;
    process.env.TZ = "Asia/Tokyo";
    try {
      // Em Tóquio já é dia 3.
      avisos.data = [{ ...aviso("a1", "Bem-vindo", null, null), created_at: "2026-11-02T20:00:00Z" }];
      abrir();
      expect(screen.getByRole("button", { name: /Bem-vindo/ })).toHaveTextContent("02/11/2026");
    } finally {
      process.env.TZ = fuso;
    }
  });

  it("marcar como lida, uma ou todas, avisa quando falha (TRV-9)", () => {
    const falhar = (_id: unknown, opcoes: { onError: (e: unknown) => void }) => opcoes.onError(new Error("permission denied"));
    lida.mockImplementation(falhar);
    todasLidas.mockImplementation(falhar);
    avisos.data = [aviso("a2", "Bem-vindo", null, null)];
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /Bem-vindo/ }));
    fireEvent.click(screen.getByRole("button", { name: "Marcar todas como lidas" }));
    expect(toast.error.mock.calls).toEqual(Array(2).fill(["Não foi possível marcar como lida. Tente de novo."]));
  });
});
