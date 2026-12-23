import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CabecalhoDaTela } from "@/components/via";
import { CascaLayout } from "./CascaLayout";
import { SoAdmin } from "./SoAdmin";

// A casca do Subido, conferida em qualquer edição: o grupo do pé do menu e o rótulo acima do título.
vi.mock("@/lib/marca", async (original) => ({ ...(await original<typeof import("@/lib/marca")>()), CANAL: "subido" }));

const auth = vi.hoisted(() => ({ isAdmin: true, role: "admin", profile: { full_name: "Ana Souza", avatar_url: null }, signOut: vi.fn() }));
const org = vi.hoisted(() => ({ data: { name: "Clínica Sorriso Leve" } as unknown, isLoading: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/useSetup", () => ({ useOrganization: () => org }));
vi.mock("@/hooks/useNotifications", () => ({ useNotificationsRealtime: () => {} }));
vi.mock("@/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("./Topo", () => ({ Topo: () => null }));
vi.mock("./Dock", () => ({ Dock: () => null }));
vi.mock("./Chegada", () => ({ Chegada: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("./tour/TourDaPlataforma", () => ({ TourDaPlataforma: () => null }));

function abrir(rota: string, tela: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route element={<CascaLayout />}>
          <Route path="*" element={tela} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const grupos = () =>
  within(screen.getByRole("navigation", { name: "Menu" })).queryAllByRole("group").map((g) => g.getAttribute("aria-labelledby"));

beforeEach(() => {
  auth.role = "admin";
  org.data = { name: "Clínica Sorriso Leve" };
  org.isLoading = false;
});

describe("a casca no Subido", () => {
  it("Configurações e Ajuda são o grupo Conta, o último do menu", () => {
    abrir("/contacts", null);
    expect(grupos()).toEqual(["menu-grupo-vendas", "menu-grupo-atendimento", "menu-grupo-analises", "menu-grupo-conta"]);
    const conta = screen.getByRole("group", { name: "Conta" });
    expect(within(conta).getAllByRole("link").map((l) => l.textContent)).toEqual(["Configurações", "Ajuda"]);
    expect(within(conta).getByRole("heading", { level: 2, name: "Conta" })).toBeInTheDocument();
  });

  it("enquanto a organização carrega, só o grupo Conta aparece", () => {
    org.data = undefined;
    org.isLoading = true;
    abrir("/contacts", null);
    expect(grupos()).toEqual(["menu-grupo-conta"]);
  });

  it.each([
    ["/dashboard", "Início"],
    ["/contacts/42", "Vendas"],
    ["/settings/team", "Conta"],
  ])("em %s, o título da tela ganha o rótulo %s", (rota, rotulo) => {
    abrir(rota, <CabecalhoDaTela titulo="A tela" />);
    expect(screen.getByTestId("cabecalho-eyebrow")).toHaveTextContent(rotulo);
  });

  it("o aviso de acesso restrito tem o cabeçalho de toda tela, com o rótulo", () => {
    auth.role = "member";
    abrir("/settings/team", <SoAdmin>a página</SoAdmin>);
    const aviso = screen.getByTestId("acesso-restrito");
    expect(within(aviso).getByTestId("cabecalho-eyebrow")).toHaveTextContent("Conta");
    expect(within(aviso).getByRole("heading", { level: 1, name: "Acesso restrito" })).toBeInTheDocument();
    expect(aviso).toHaveTextContent("Só quem administra a conta abre esta parte das Configurações.");
    expect(screen.queryByText("a página")).not.toBeInTheDocument();
  });
});
