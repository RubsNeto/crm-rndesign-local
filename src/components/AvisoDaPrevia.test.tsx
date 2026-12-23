import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvisoDaPrevia } from "./AvisoDaPrevia";
import { CodigoParaOSite } from "./settings/formularios/CodigoParaOSite";
import { ConvitesAbertos } from "./settings/usuarios/ConvitesAbertos";
import type { CaptureForm } from "@/hooks/useCaptureForms";

const h = vi.hoisted(() => ({ previa: false }));
vi.mock("@/lib/previa", async (original) => ({
  ...(await original<typeof import("@/lib/previa")>()),
  naPrevia: () => h.previa,
}));
vi.mock("@/hooks/useTeamManagement", () => ({
  useConvites: () => ({
    data: [{ id: "c1", email: "ana@empresa.com.br", papel: "agent", crm_role: "vendedor", expira_em: new Date(Date.now() + 864e5).toISOString() }],
  }),
}));

const soParaVoce = /Você está na prévia do Lovable, que só abre para você\./;

beforeEach(() => {
  h.previa = false;
});

describe("AvisoDaPrevia", () => {
  it("só aparece na prévia, com o que fazer", () => {
    const { rerender } = render(<AvisoDaPrevia>Publique o app.</AvisoDaPrevia>);
    expect(screen.queryByText(soParaVoce)).not.toBeInTheDocument();
    h.previa = true;
    rerender(<AvisoDaPrevia>Publique o app e mande.</AvisoDaPrevia>);
    expect(screen.getByRole("alert")).toHaveTextContent("Publique o app e mande.");
  });

  it("aparece onde a pessoa copia um link para mandar: o convite e o código do formulário", () => {
    h.previa = true;
    render(<ConvitesAbertos aoCancelar={() => {}} />);
    expect(screen.getByText(soParaVoce)).toHaveTextContent("copie o link pelo endereço publicado");
    render(<CodigoParaOSite form={{ id: "f1", slug: "contato", name: "Contato" } as CaptureForm} onClose={() => {}} />);
    expect(screen.getByText(/copie o código pelo endereço publicado/)).toBeInTheDocument();
  });
});
