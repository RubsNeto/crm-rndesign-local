import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";
import NotificationPreferences from "./NotificationPreferences";

/** O que você recebe (CFG-11): o interruptor anda na hora, grava só o canal tocado, um de cada vez, e volta se não gravar. */
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("sonner", () => ({ toast: avisos }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
const pessoa = vi.hoisted(() => ({ user: { id: "u1" } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => pessoa }));
vi.mock("@/hooks/useNotificationTemplates", () => ({
  NOTIFICATION_EVENTS: [
    { type: "deal_won", label: "Negócio ganho", description: "" },
    { type: "task_due", label: "Tarefa vencendo", description: "" },
  ],
}));

type Linha = Record<string, unknown>;
let noBanco: Linha[];
/** Cada gravação espera o teste soltar. */
let soltar: ((erro?: Error) => void)[];

beforeEach(() => {
  noBanco = [{ id: "p1", org_id: "org-1", user_id: "u1", event_type: "deal_won", channel_in_app: true, channel_email: false, channel_whatsapp: false }];
  soltar = [];
  avisos.error.mockReset();
  servidor.zerar();
  servidor.responder = (p) => {
    if (p.acao === "select") return noBanco.map((l) => ({ ...l }));
    return new Promise((pronto) => soltar.push((erro) => {
      if (erro) return pronto(erro);
      const nova = p.dados as Linha;
      const atual = noBanco.find((l) => l.event_type === nova.event_type);
      if (atual) Object.assign(atual, nova);
      else noBanco.push({ id: "novo", channel_in_app: true, channel_email: false, channel_whatsapp: false, ...nova });
      pronto([]);
    }));
  };
});

async function montar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  render(<QueryClientProvider client={cliente}><NotificationPreferences /></QueryClientProvider>);
  await screen.findByRole("switch", { name: "Negócio ganho, por e-mail" });
}
const interruptor = (nome: string) => screen.getByRole("switch", { name: nome });
const EMAIL = "Negócio ganho, por e-mail";
const WHATSAPP = "Negócio ganho, pelo WhatsApp";
const gravou = () => servidor.gravados("notification_preferences", "upsert");
const linha = (canal: string, valor: boolean, evento = "deal_won") => ({ org_id: "org-1", user_id: "u1", event_type: evento, [canal]: valor });

describe("os interruptores dos avisos", () => {
  it("dois toques seguidos no mesmo aviso: os dois ficam, cada um grava só o seu canal, um de cada vez", async () => {
    await montar();
    fireEvent.click(interruptor(EMAIL));
    fireEvent.click(interruptor(WHATSAPP));
    // Andam na hora, antes de gravar.
    await waitFor(() => expect(interruptor(EMAIL)).toBeChecked());
    await waitFor(() => expect(interruptor(WHATSAPP)).toBeChecked());
    await waitFor(() => expect(soltar).toHaveLength(1));
    expect(gravou()).toEqual([linha("channel_email", true)]);
    await act(async () => { soltar[0](); });
    await waitFor(() => expect(soltar).toHaveLength(2));
    // Entre um e outro, a tela não volta atrás.
    expect(interruptor(WHATSAPP)).toBeChecked();
    await act(async () => { soltar[1](); });
    expect(gravou()).toEqual([linha("channel_email", true), linha("channel_whatsapp", true)]);
    expect(servidor.pedidos.find((p) => p.acao === "upsert")?.opcoes).toEqual({ onConflict: "user_id,org_id,event_type" });
    await waitFor(() => expect(servidor.pedidos.filter((p) => p.acao === "select")).toHaveLength(2));
    expect(noBanco[0]).toMatchObject({ channel_in_app: true, channel_email: true, channel_whatsapp: true });
    expect(interruptor(EMAIL)).toBeChecked();
    expect(interruptor(WHATSAPP)).toBeChecked();
  });

  it("aviso sem preferência gravada: liga um canal e os outros seguem o padrão", async () => {
    await montar();
    fireEvent.click(interruptor("Tarefa vencendo, por e-mail"));
    await waitFor(() => expect(interruptor("Tarefa vencendo, por e-mail")).toBeChecked());
    expect(interruptor("Tarefa vencendo, no app")).toBeChecked();
    expect(interruptor("Tarefa vencendo, pelo WhatsApp")).not.toBeChecked();
    await waitFor(() => expect(soltar).toHaveLength(1));
    await act(async () => { soltar[0](); });
    expect(gravou()).toEqual([linha("channel_email", true, "task_due")]);
  });

  it("não gravou: o interruptor volta, o outro canal fica, e o aviso diz", async () => {
    await montar();
    fireEvent.click(interruptor(EMAIL));
    await waitFor(() => expect(interruptor(EMAIL)).toBeChecked());
    await waitFor(() => expect(soltar).toHaveLength(1));
    // Sem internet também na releitura: quem volta o interruptor é a própria tela.
    servidor.responder = () => new Error("permission denied for table x");
    await act(async () => { soltar[0](new Error("permission denied for table x")); });
    await waitFor(() => expect(interruptor(EMAIL)).not.toBeChecked());
    expect(interruptor("Negócio ganho, no app")).toBeChecked();
    expect(avisos.error).toHaveBeenCalledWith("Não foi possível salvar a preferência. Tente de novo.");
  });
});
