import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

import { usePrimeiroAcesso } from "./usePrimeiroAcesso";

function abrir(instalacao: "nova" | "normal") {
  document.documentElement.dataset.instalacao = instalacao;
  const cliente = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
  return renderHook(() => usePrimeiroAcesso().primeiroAcesso, { wrapper }).result;
}

beforeEach(() => rpc.mockReset().mockResolvedValue({ data: true, error: null }));
afterEach(() => { delete document.documentElement.dataset.instalacao; });

describe("usePrimeiroAcesso", () => {
  it("cópia com dono: nunca, e o banco nem é perguntado", async () => {
    expect(abrir("normal").current).toBe(false);
    await Promise.resolve();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("cópia nova: a tela já nasce certa, antes de o banco responder", async () => {
    const lido = abrir("nova");
    expect(lido.current).toBe(true);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("instancia_sem_usuarios"));
    expect(lido.current).toBe(true);
  });

  it("página de cópia nova aberta há horas: alguém já se cadastrou, e volta a tela comum", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const lido = abrir("nova");
    await waitFor(() => expect(lido.current).toBe(false));
  });
});
