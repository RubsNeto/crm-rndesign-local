import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conversation } from "@/hooks/useConversations";

/**
 * O MessagePanel sozinho: o rascunho do Seu dia (o contrato da prop; o caminho inteiro, com o
 * state da navegação, está em Inbox.test.tsx), o envio, a rolagem e a leitura. Os hooks do
 * banco são falsos.
 */
const fio = vi.hoisted(() => ({ mensagens: [] as unknown[] }));
const mut = vi.hoisted(() => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }));
const lida = vi.hoisted(() => ({ mutate: vi.fn() }));
const envio = vi.hoisted(() => ({ envios: [] as unknown[], enviar: vi.fn(), tentarDeNovo: vi.fn(), apagar: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
const pessoa = vi.hoisted(() => ({ user: { id: "u1" }, isAdmin: true, profile: { crm_role: null as string | null } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => pessoa }));
vi.mock("@/hooks/useConversations", async (original) => ({
  ...(await original<typeof import("@/hooks/useConversations")>()),
  useMessages: () => ({ data: fio.mensagens, isLoading: false, isFetching: false }),
  useUpdateConversation: () => mut,
  useMarkRead: () => lida,
}));
vi.mock("@/hooks/useEnvios", () => ({ useEnvios: () => envio }));
vi.mock("@/hooks/useNps", () => ({ useNpsConfig: () => ({ data: null }) }));
vi.mock("@/components/whatsapp/IaParada", () => ({ IaParada: () => <span data-testid="ia-parada" /> }));
vi.mock("@/hooks/useScheduledMessages", () => ({
  useScheduledMessages: () => ({ data: [] }),
  useCancelScheduledMessage: () => mut,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/whatsapp/LinkContactDialog", () => ({ LinkContactDialog: () => null }));
vi.mock("@/components/whatsapp/ReportAIResponseDialog", () => ({
  ReportAIResponseDialog: ({ messageId }: { messageId: string | null }) =>
    messageId ? <div data-testid="janela-reportar">{messageId}</div> : null,
}));
vi.mock("@/components/whatsapp/TransferDialog", () => ({ TransferDialog: () => null }));
vi.mock("@/components/whatsapp/SendTemplateDialog", () => ({ SendTemplateDialog: () => null }));
vi.mock("@/components/whatsapp/QuickReplyPicker", () => ({ QuickReplyPicker: () => null }));
vi.mock("@/components/contacts/ScheduleMessageDialog", () => ({ ScheduleMessageDialog: () => null }));

import { MessagePanel } from "./MessagePanel";

const CONVERSA = "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d";
const conversa = {
  id: CONVERSA, channel: "whatsapp", status: "human_takeover", provider: "evolution", unread_count: 0,
  last_message_at: "2026-11-19T10:00:00Z", contact: { id: "ct1", first_name: "Ana", last_name: null, avatar_url: null },
  phone_number: "5511999990000", tags: [],
} as unknown as Conversation;
const mensagem = (id: string, extra: Record<string, unknown> = {}) => ({
  id, conversation_id: CONVERSA, direction: "inbound", type: "text", content: `mensagem ${id}`, is_from_ai: false,
  is_internal_note: false, scheduled_message_id: null, sent_at: "2026-11-19T10:00:00Z", created_at: "2026-11-19T10:00:00Z", ...extra,
});

const painel = (props: Partial<Parameters<typeof MessagePanel>[0]> = {}) => (
  <MessagePanel conversation={conversa} {...props} />
);
const campo = () => document.querySelector<HTMLTextAreaElement>('[data-testid="inbox-caixa"] textarea');

beforeEach(() => {
  fio.mensagens = [mensagem("m1")];
  Element.prototype.scrollIntoView = vi.fn();
  mut.mutate.mockReset();
  mut.mutateAsync.mockReset();
  for (const espiao of [lida.mutate, envio.enviar, envio.tentarDeNovo, envio.apagar]) espiao.mockReset();
  envio.envios = [];
  Object.assign(pessoa, { isAdmin: true, profile: { crm_role: null } });
});

describe("MessagePanel com o rascunho do Seu dia", () => {
  it("preenche uma vez por id: re-desenhar com o mesmo rascunho não apaga o que a pessoa mexeu", () => {
    const { rerender } = render(painel({ rascunho: { id: "k1", texto: "Primeiro" } }));
    expect(campo()?.value).toBe("Primeiro");
    fireEvent.change(campo()!, { target: { value: "Mexido à mão" } });
    // O mesmo rascunho de novo, com uma mensagem nova chegando: fica o que a pessoa mexeu.
    fio.mensagens = [mensagem("m1"), mensagem("m2")];
    rerender(painel({ rascunho: { id: "k1", texto: "Primeiro" } }));
    expect(campo()?.value).toBe("Mexido à mão");
  });

  it("diz a quem deu o rascunho que ele foi para o campo, uma vez", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({ rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar }));
    rerender(painel({ rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar }));
    expect(aoUsar).toHaveBeenCalledTimes(1);
    expect(aoUsar).toHaveBeenCalledWith("k1", "entrou");
  });

  it("com texto da pessoa no campo, o rascunho não troca o que ela escreveu, e diz que o campo tinha texto", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({ aoUsarRascunho: aoUsar }));
    fireEvent.change(campo()!, { target: { value: "Oi Ana, já te respondo" } });
    rerender(painel({ rascunho: { id: "k1", texto: "Oi, Ana! Posso te mandar a proposta hoje?" }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("Oi Ana, já te respondo");
    expect(aoUsar).toHaveBeenCalledTimes(1);
    expect(aoUsar).toHaveBeenCalledWith("k1", "campo_com_texto");
    expect(envio.enviar).not.toHaveBeenCalled();
  });

  it("também a nota interna que a pessoa escrevia fica, e o campo segue na nota", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({ aoUsarRascunho: aoUsar }));
    const nota = () => screen.getByRole("button", { name: "Nota interna" });
    fireEvent.click(nota());
    expect(nota()).toHaveAttribute("aria-pressed", "true");
    expect(campo()).toHaveAttribute("placeholder", "Escreva uma nota interna");
    fireEvent.change(campo()!, { target: { value: "Cliente pediu desconto" } });
    rerender(painel({ rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("Cliente pediu desconto");
    // Segue na nota: o botão ligado, o campo da nota e o Anotar.
    expect(nota()).toHaveAttribute("aria-pressed", "true");
    expect(campo()).toHaveAccessibleName("Nota interna");
    expect(campo()).toHaveAttribute("placeholder", "Escreva uma nota interna");
    expect(screen.getByRole("button", { name: "Anotar" })).toBeInTheDocument();
    expect(aoUsar).toHaveBeenCalledWith("k1", "campo_com_texto");
  });

  it("só espaço em branco não é texto: o rascunho entra", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({ aoUsarRascunho: aoUsar }));
    fireEvent.change(campo()!, { target: { value: "  \n " } });
    rerender(painel({ rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("Oi, Ana.");
    expect(aoUsar).toHaveBeenCalledWith("k1", "entrou");
  });

  it("um rascunho intocado não é texto da pessoa: o seguinte entra no lugar dele; o mexido fica", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({ rascunho: { id: "k1", texto: "Primeiro" }, aoUsarRascunho: aoUsar }));
    rerender(painel({ rascunho: { id: "k2", texto: "Segundo" }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("Segundo");
    expect(aoUsar).toHaveBeenLastCalledWith("k2", "entrou");
    fireEvent.change(campo()!, { target: { value: "Segundo, com um ajuste" } });
    rerender(painel({ rascunho: { id: "k3", texto: "Terceiro" }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("Segundo, com um ajuste");
    expect(aoUsar).toHaveBeenLastCalledWith("k3", "campo_com_texto");
  });

  it("sem campo, diz que não usou e não põe nada no estado do campo", () => {
    const aoUsar = vi.fn();
    const { rerender } = render(painel({
      conversation: { ...conversa, status: "closed" }, rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar,
    }));
    expect(campo()).toBeNull();
    expect(aoUsar).toHaveBeenCalledTimes(1);
    expect(aoUsar).toHaveBeenCalledWith("k1", "sem_campo");
    // Reaberta, o campo vem vazio: o rascunho não ficou escondido no estado.
    rerender(painel({ conversation: conversa, rascunho: { id: "k1", texto: "Oi, Ana." }, aoUsarRascunho: aoUsar }));
    expect(campo()?.value).toBe("");
  });

  it("sem rascunho, o campo abre vazio, como sempre", () => {
    render(painel());
    expect(campo()?.value).toBe("");
  });
});

describe("MessagePanel: enviar", () => {
  it("o campo esvazia na hora e segue com o foco, para a próxima mensagem", () => {
    render(painel());
    fireEvent.change(campo()!, { target: { value: "  Seu pedido saiu hoje  " } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(envio.enviar).toHaveBeenCalledWith("Seu pedido saiu hoje", false);
    expect(campo()?.value).toBe("");
    expect(document.activeElement).toBe(campo());
  });

  it("Enter envia, Shift+Enter quebra a linha, e só espaço não sai", () => {
    render(painel());
    fireEvent.change(campo()!, { target: { value: "   " } });
    fireEvent.keyDown(campo()!, { key: "Enter" });
    fireEvent.change(campo()!, { target: { value: "Oi" } });
    fireEvent.keyDown(campo()!, { key: "Enter", shiftKey: true });
    expect(envio.enviar).not.toHaveBeenCalled();
    fireEvent.keyDown(campo()!, { key: "Enter" });
    expect(envio.enviar).toHaveBeenCalledTimes(1);
  });

  it("a nota interna sai como nota", () => {
    render(painel());
    fireEvent.click(screen.getByRole("button", { name: "Nota interna" }));
    fireEvent.change(campo()!, { target: { value: "Pediu desconto" } });
    fireEvent.click(screen.getByRole("button", { name: "Anotar" }));
    expect(envio.enviar).toHaveBeenCalledWith("Pediu desconto", true);
  });

  it("o que ainda está saindo aparece no fim da conversa", () => {
    envio.envios = [{ id: "e1", texto: "Já te mando", nota: false, quando: "2026-11-19T10:05:00Z", falha: null, semInternet: false }];
    render(painel());
    expect(screen.getByText("Já te mando")).toBeInTheDocument();
    expect(screen.getByText("Enviando")).toBeInTheDocument();
  });

  it("a que falhou tenta de novo com o mesmo id, sem duplicar", () => {
    fio.mensagens = [mensagem("m1"), mensagem("m2", { direction: "outbound", status: "failed", erro_do_envio: "O número não tem WhatsApp." })];
    render(painel());
    expect(screen.getByText("Não enviada. O número não tem WhatsApp.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(envio.tentarDeNovo).toHaveBeenCalledWith({ id: "m2", texto: "mensagem m2", nota: false });
  });

  it("numa conversa encerrada não há como tentar de novo: ela precisa ser reaberta", () => {
    fio.mensagens = [mensagem("m2", { direction: "outbound", status: "failed", erro_do_envio: "Sem conexão." })];
    render(painel({ conversation: { ...conversa, status: "closed" } }));
    expect(screen.getByText("Não enviada. Sem conexão.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
  });
});

describe("MessagePanel: a rolagem", () => {
  const rolar = vi.fn();
  /** No jsdom nada tem altura: aqui o histórico tem 2.000 px, mostra 500 e está rolado até `topo`. */
  const historicoEm = (topo: number) => {
    const h = document.querySelector(".via-scroll") as HTMLElement;
    Object.defineProperties(h, {
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 500, configurable: true },
    });
    h.scrollTop = topo;
    fireEvent.scroll(h);
    return h;
  };
  const nova = () => screen.queryByTestId("conversa-mensagem-nova");
  beforeEach(() => {
    rolar.mockReset();
    Element.prototype.scrollTo = rolar as unknown as typeof Element.prototype.scrollTo;
  });

  it("abre no fim, e acompanha o que chega enquanto a pessoa está no fim", () => {
    const { rerender } = render(painel());
    expect(rolar).toHaveBeenCalledTimes(1);
    historicoEm(1500);
    fio.mensagens = [mensagem("m1"), mensagem("m2")];
    rerender(painel());
    expect(rolar).toHaveBeenCalledTimes(2);
    expect(nova()).toBeNull();
  });

  it("quem lê o histórico não é puxado para o fim: vê o botão, que leva até lá", () => {
    const { rerender } = render(painel());
    historicoEm(300);
    fio.mensagens = [mensagem("m1"), mensagem("m2")];
    rerender(painel());
    expect(rolar).toHaveBeenCalledTimes(1);
    fireEvent.click(nova()!);
    expect(rolar).toHaveBeenCalledTimes(2);
    expect(rolar).toHaveBeenLastCalledWith({ top: 2000, behavior: "smooth" });
    expect(nova()).toBeNull();
  });

  it("o botão some quando a pessoa chega ao fim sozinha", () => {
    const { rerender } = render(painel());
    historicoEm(300);
    fio.mensagens = [mensagem("m1"), mensagem("m2")];
    rerender(painel());
    expect(nova()).not.toBeNull();
    historicoEm(1500);
    expect(nova()).toBeNull();
  });

  it("o que a própria pessoa manda leva ao fim, mesmo lendo o histórico", () => {
    const { rerender } = render(painel());
    historicoEm(300);
    envio.envios = [{ id: "e1", texto: "Oi", nota: false, quando: "2026-11-19T10:05:00Z", falha: null, semInternet: false }];
    rerender(painel());
    expect(rolar).toHaveBeenCalledTimes(2);
    expect(nova()).toBeNull();
  });

  it("entregue e lida mudam a bolha sem mexer na leitura", () => {
    fio.mensagens = [mensagem("m1", { direction: "outbound", status: "sent" })];
    const { rerender } = render(painel());
    historicoEm(300);
    fio.mensagens = [mensagem("m1", { direction: "outbound", status: "read" })];
    rerender(painel());
    expect(screen.getByText("Lida")).toBeInTheDocument();
    expect(rolar).toHaveBeenCalledTimes(1);
    expect(nova()).toBeNull();
  });
});

describe("MessagePanel: marcar como lida", () => {
  const aba = (estado: "visible" | "hidden") => {
    Object.defineProperty(document, "visibilityState", { value: estado, configurable: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
  };
  const comNaoLida = { ...conversa, unread_count: 2 } as Conversation;
  beforeEach(() => aba("visible"));

  it("com a conversa à vista, o que chegou já está lido", () => {
    render(painel({ conversation: comNaoLida }));
    expect(lida.mutate).toHaveBeenCalledWith(CONVERSA);
  });

  it("com o CRM em outra aba, só conta como lida quando a pessoa volta", () => {
    aba("hidden");
    render(painel({ conversation: comNaoLida }));
    expect(lida.mutate).not.toHaveBeenCalled();
    aba("visible");
    expect(lida.mutate).toHaveBeenCalledTimes(1);
  });

  it("sem nada por ler, não grava nada", () => {
    render(painel());
    expect(lida.mutate).not.toHaveBeenCalled();
  });
});

describe("MessagePanel: a IA", () => {
  const daIA = mensagem("ia1", { direction: "outbound", is_from_ai: true, content: "O frete é grátis." });

  it("reportar uma resposta abre a janela com ela", () => {
    fio.mensagens = [daIA];
    render(painel());
    fireEvent.click(screen.getByRole("button", { name: "Reportar esta resposta da IA" }));
    expect(screen.getByTestId("janela-reportar")).toHaveTextContent("ia1");
  });

  it("quem só atende não reporta", () => {
    Object.assign(pessoa, { isAdmin: false, profile: { crm_role: "agente" } });
    fio.mensagens = [daIA];
    render(painel());
    expect(screen.queryByRole("button", { name: "Reportar esta resposta da IA" })).toBeNull();
  });

  it("o motivo de ela não responder só aparece na conversa que está com ela, e não na demonstração", () => {
    const comIA = { ...conversa, status: "ai_active" } as Conversation;
    const { rerender } = render(painel({ conversation: comIA }));
    expect(screen.getByTestId("ia-parada")).toBeInTheDocument();
    rerender(painel({ conversation: { ...comIA, is_demo: true } }));
    expect(screen.queryByTestId("ia-parada")).toBeNull();
    rerender(painel());
    expect(screen.queryByTestId("ia-parada")).toBeNull();
  });
});
