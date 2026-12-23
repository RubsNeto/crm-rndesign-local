import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversation } from "@/hooks/useConversations";
import { servidor } from "@/test/supabaseDeTeste";
import { LinkContactDialog } from "./LinkContactDialog";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: avisos }));

const CONVERSA = {
  id: "conv-1", org_id: "org-1", channel: "whatsapp", provider: "meta_official", phone_number: "5511987654321",
  channel_contact_id: null, channel_contact_name: "Ana Clara Souza", contact: null, contact_id: null, status: "human_takeover",
} as unknown as Conversation;
const aoMudar = vi.fn();

async function criar(conversa: Partial<Conversation> = {}) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LinkContactDialog conversation={{ ...CONVERSA, ...conversa }} onOpenChange={aoMudar} />
    </QueryClientProvider>,
  );
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: /^Criar novo/ })));
  await waitFor(() => expect(avisos.success.mock.calls.length + avisos.error.mock.calls.length).toBe(1));
}
const vinculadoA = () => servidor.gravados("conversations", "update").at(-1);

beforeEach(() => {
  servidor.zerar();
  servidor.responder = (p) => (p.acao === "insert" ? { id: "c-novo" } : p.acao === "update" ? { id: "conv-1" } : []);
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("vincular a conversa a um contato novo", () => {
  it("cria com o nome e o telefone da conversa, e vincula", async () => {
    await criar();
    expect(servidor.gravados("contacts")).toEqual([
      { first_name: "Ana", last_name: "Clara Souza", status: "lead", source: "whatsapp", whatsapp_phone: "5511987654321", org_id: "org-1" },
    ]);
    expect(vinculadoA()).toMatchObject({ contact_id: "c-novo" });
    expect(avisos.success).toHaveBeenCalledWith("Contato criado e vinculado.");
    expect(aoMudar).toHaveBeenCalledWith(false);
  });

  it("sem nome, o contato aparece com o telefone como se lê", async () => {
    await criar({ channel_contact_name: null });
    expect(servidor.gravados("contacts")[0]).toMatchObject({ first_name: "(11) 98765-4321", last_name: null, whatsapp_phone: "5511987654321" });
  });

  it("quem não mostra o telefone não ganha um telefone inventado: é reconhecido pelo código do canal", async () => {
    await criar({ phone_number: "BR.13491208655302741918", channel_contact_id: "BR.13491208655302741918", channel_contact_name: null });
    const [contato] = servidor.gravados("contacts") as Record<string, unknown>[];
    expect(contato).toMatchObject({ first_name: "Sem nome", custom_fields: { channel: "whatsapp", channel_contact_id: "BR.13491208655302741918" } });
    expect(contato).not.toHaveProperty("whatsapp_phone");
    expect(servidor.chamadas.map(([nome]) => nome)).not.toContain("contatos_com_o_telefone");
  });

  it("o telefone já é de alguém do CRM: vincula a essa pessoa, sem criar outra", async () => {
    servidor.chamar = (nome) => (nome === "contatos_com_o_telefone" ? [{ id: "c-ana", first_name: "Ana", last_name: "Lima" }] : []);
    await criar();
    expect(servidor.gravados("contacts")).toEqual([]);
    expect(vinculadoA()).toMatchObject({ contact_id: "c-ana" });
    expect(avisos.success).toHaveBeenCalledWith("Este telefone já é de Ana Lima. A conversa foi vinculada a esse contato.");
  });

  it("não deu para vincular: diz, e a janela continua aberta", async () => {
    servidor.responder = (p) => (p.tabela === "conversations" ? new Error("permission denied") : { id: "c-novo" });
    await criar();
    expect(avisos.error).toHaveBeenCalledWith("Não foi possível vincular. Tente de novo.");
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it("a conversa saiu da carteira com a janela aberta: diz, em vez de dizer que vinculou", async () => {
    servidor.responder = (p) => (p.tabela === "conversations" ? [] : { id: "c-novo" });
    await criar();
    expect(avisos.error).toHaveBeenCalledWith("Esta conversa não está mais com você. Recarregue a página.");
    expect(avisos.success).not.toHaveBeenCalled();
    expect(aoMudar).not.toHaveBeenCalled();
  });
});
