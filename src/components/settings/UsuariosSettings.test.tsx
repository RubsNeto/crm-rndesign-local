import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UsuariosSettings from "./UsuariosSettings";

/**
 * Usuários: a equipe primeiro e "Segurança e acesso" por último, na âncora
 * `#seguranca` (o link antigo /settings/security leva até ela). As regras de
 * acesso gravam em project_config como antes; o erro de validação fica no campo.
 */

const { estado } = vi.hoisted(() => ({ estado: { admin: true, papel: null as string | null } }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ isAdmin: estado.admin, profile: estado.papel ? { crm_role: estado.papel } : null }),
}));
vi.mock("@/components/settings/TeamSettings", () => ({ default: () => <section data-testid="equipe" /> }));
vi.mock("@/components/settings/usuarios/RegrasDaEquipe", () => ({ RegrasDaEquipe: () => <section data-testid="regras" /> }));
vi.mock("@/components/team/AgentLoadPanel", () => ({ AgentLoadPanel: () => <section data-testid="atendimento" /> }));
beforeEach(() => {
  estado.admin = true;
  estado.papel = null;
});

describe("UsuariosSettings", () => {
  it("a equipe, as regras dela, o atendimento e, por último, Segurança e acesso na âncora #seguranca", async () => {
    const { container } = render(<UsuariosSettings />);
    const secoes = Array.from(container.firstElementChild!.children);
    expect(secoes.map((s) => s.getAttribute("data-testid"))).toEqual(["equipe", "regras", "atendimento", "settings-secao-seguranca"]);
    const seguranca = secoes[3];
    expect(seguranca).toHaveAttribute("id", "seguranca");
    expect(within(seguranca as HTMLElement).getByRole("heading", { level: 2, name: "Segurança e acesso" })).toBeInTheDocument();
    expect(screen.getByText(/O acesso master pertence a admin@example.com/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("sem administrador, sem a seção de segurança", () => {
    estado.admin = false;
    render(<UsuariosSettings />);
    expect(document.getElementById("seguranca")).toBeNull();
  });
});

describe("Usuários: o que cada papel vê (EquipeSettings)", () => {
  it("administrador: a equipe e o atendimento agora", () => {
    render(<UsuariosSettings />);
    expect(screen.getByTestId("equipe")).toBeInTheDocument();
    expect(screen.getByTestId("atendimento")).toBeInTheDocument();
  });

  it.each(["gerente", "diretor"])("%s: só o atendimento agora, sem a equipe nem a segurança", (papel) => {
    estado.admin = false;
    estado.papel = papel;
    render(<UsuariosSettings />);
    expect(screen.getByTestId("atendimento")).toBeInTheDocument();
    expect(screen.queryByTestId("equipe")).toBeNull();
    expect(screen.queryByTestId("regras")).toBeNull();
    expect(screen.queryByText("Acesso restrito")).toBeNull();
    expect(document.getElementById("seguranca")).toBeNull();
  });

  it.each([null, "vendedor"])("membro (papel %s): o aviso de acesso restrito, sem a equipe nem o atendimento", (papel) => {
    estado.admin = false;
    estado.papel = papel;
    render(<UsuariosSettings />);
    expect(screen.getByText("Acesso restrito")).toBeInTheDocument();
    expect(screen.getByText("O painel da equipe é para administradores, diretores e gerentes.")).toBeInTheDocument();
    expect(screen.queryByTestId("equipe")).toBeNull();
    expect(screen.queryByTestId("atendimento")).toBeNull();
  });
});
