// As campanhas na tela: quem envia é o servidor, então a lista relê sozinha enquanto há o que
// acompanhar, e toda ação relê no fim, dando certo ou errado.
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor } from "@/test/supabaseDeTeste";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));

import {
  quandoReler, useAudiencePreview, useCampaigns, useCancelCampaign, useCreateCampaign, useDeleteCampaign,
  usePauseCampaign, useResultadoDaCampanha, useSendCampaign, type NovaCampanha,
} from "./useCampaigns";

function montar<T>(hook: () => T) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const recarregar = vi.spyOn(qc, "invalidateQueries");
  const envolver = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { ...renderHook(hook, { wrapper: envolver }), recarregar };
}

beforeEach(() => servidor.zerar());

describe("quandoReler: de quanto em quanto tempo a lista relê", () => {
  const agora = Date.parse("2026-12-22T12:00:00Z");
  const agendada = (scheduled_at: string | null) => ({ status: "scheduled", scheduled_at });

  it("com uma saindo, a cada 5 segundos; sem nada para acompanhar, não relê", () => {
    expect(quandoReler([{ status: "sending", scheduled_at: null }, agendada("2026-12-25T12:00:00Z")], agora)).toBe(5_000);
    expect(quandoReler([{ status: "completed", scheduled_at: "2026-12-25T12:00:00Z" }, { status: "paused", scheduled_at: null }], agora)).toBe(false);
    expect(quandoReler(undefined, agora)).toBe(false);
  });

  it("com uma agendada, logo depois da hora da primeira", () => {
    expect(quandoReler([agendada("2026-12-22T13:00:00Z"), agendada("2026-12-22T12:10:00Z")], agora)).toBe(10 * 60_000 + 5_000);
  });

  it("a hora já passou e ela ainda não saiu: tenta de novo sem martelar o servidor", () => {
    expect(quandoReler([agendada("2026-12-22T11:59:00Z")], agora)).toBe(15_000);
  });

  // setInterval com mais de 24 dias estoura o número do navegador e vira um laço sem pausa.
  it("agendada para daqui a meses: no máximo um dia", () => {
    expect(quandoReler([agendada("2027-06-01T12:00:00Z")], agora)).toBe(24 * 60 * 60_000);
  });
});

describe("useCampaigns e o público", () => {
  it("lê as campanhas da empresa, da mais nova para a mais antiga", async () => {
    servidor.responder = () => [{ id: "c1", status: "draft" }];
    const { result } = montar(() => useCampaigns());
    await waitFor(() => expect(result.current.data).toEqual([{ id: "c1", status: "draft" }]));
    expect(filtro(servidor.pedidos[0], "eq", "org_id")).toBe("org-1");
    expect(servidor.pedidos[0].filtros).toContainEqual(["order", "created_at", { ascending: false }]);
  });

  // Na contagem os argumentos vão no endereço, e um null chegaria ao banco como o texto "null".
  it("sem tag, o argumento fica de fora do pedido", async () => {
    montar(() => useAudiencePreview("whatsapp", null, true));
    montar(() => useAudiencePreview("whatsapp", "t1", true));
    await waitFor(() => expect(servidor.chamadas).toHaveLength(2));
    expect(servidor.chamadas).toEqual([
      ["publico_da_campanha", { p_canal: "whatsapp" }],
      ["publico_da_campanha", { p_canal: "whatsapp", p_tag: "t1" }],
    ]);
  });

  it("não conta enquanto a pessoa não escolheu a tag", async () => {
    const { result } = montar(() => useAudiencePreview("whatsapp", null, false));
    expect(result.current.fetchStatus).toBe("idle");
    expect(servidor.chamadas).toEqual([]);
  });
});

describe("useCreateCampaign", () => {
  const NOVA: NovaCampanha = {
    nome: "Promo", mensagem: "Olá {{1}}", canal: "whatsapp", provedor: "zernio", contaId: "n1", tagId: "t1",
    quando: "2026-12-24T12:00:00.000Z", modelo: { nome: "oferta", idioma: "pt_BR" }, variaveis: [{ fonte: "nome", valor: "cliente" }],
  };

  it("cria tudo num pedido só, com o número escolhido, e a lista relê", async () => {
    servidor.chamar = () => [{ campanha: "nova", total: 12 }];
    const { result, recarregar } = montar(() => useCreateCampaign());
    await expect(result.current.mutateAsync(NOVA)).resolves.toEqual({ id: "nova", total: 12 });
    expect(servidor.chamadas).toEqual([["criar_campanha", {
      p_nome: "Promo", p_mensagem: "Olá {{1}}", p_canal: "whatsapp", p_provedor: "zernio", p_conta: "n1", p_tag: "t1",
      p_quando: "2026-12-24T12:00:00.000Z", p_modelo: "oferta", p_idioma: "pt_BR", p_variaveis: [{ fonte: "nome", valor: "cliente" }],
    }]]);
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ["campaigns", "org-1"] });
  });

  it("o banco recusa: o motivo dele chega à tela", async () => {
    servidor.chamar = () => new Error("Nenhum contato deste público pode receber mensagem neste canal.");
    const { result } = montar(() => useCreateCampaign());
    await expect(result.current.mutateAsync(NOVA)).rejects.toMatchObject({ message: "Nenhum contato deste público pode receber mensagem neste canal." });
  });
});

// O disparo pode falhar para a tela depois de já ter começado: sem reler no erro, a lista
// seguia mostrando "Rascunho" numa campanha que está saindo.
describe("useSendCampaign: disparar e continuar", () => {
  const releuALista = (recarregar: ReturnType<typeof montar>["recarregar"]) =>
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ["campaigns", "org-1"] });

  it("dá certo: chama a function com a campanha e recarrega a lista", async () => {
    servidor.chamar = () => ({ ok: true });
    const { result, recarregar } = montar(() => useSendCampaign());
    await act(async () => { await result.current.mutateAsync("c1"); });
    expect(servidor.chamadas).toEqual([["campaign-dispatcher", { campaign_id: "c1" }]]);
    releuALista(recarregar);
  });

  it("estoura o tempo: lança o erro e recarrega a lista do mesmo jeito", async () => {
    servidor.chamar = () => new Error("Tempo esgotado.");
    const { result, recarregar } = montar(() => useSendCampaign());
    await expect(result.current.mutateAsync("c1")).rejects.toThrow("Tempo esgotado.");
    releuALista(recarregar);
  });

  it("a function responde com erro no corpo: lança e recarrega a lista", async () => {
    servidor.chamar = () => ({ error: "Esta campanha já terminou." });
    const { result, recarregar } = montar(() => useSendCampaign());
    await expect(result.current.mutateAsync("c1")).rejects.toThrow("Esta campanha já terminou.");
    releuALista(recarregar);
  });
});

describe("pausar, cancelar e excluir: só a campanha que ainda está como a tela mostrava", () => {
  it.each([
    ["pausar", usePauseCampaign, { status: "paused" }, ["sending"]],
    ["cancelar", useCancelCampaign, { status: "cancelled" }, ["draft", "scheduled", "sending", "paused"]],
  ])("%s", async (_nome, hook, mudanca, de) => {
    servidor.responder = () => [{ id: "c1" }];
    const { result, recarregar } = montar(() => hook());
    await act(async () => { await result.current.mutateAsync("c1"); });
    const [pedido] = servidor.pedidos;
    expect(pedido).toMatchObject({ tabela: "campaigns", acao: "update", dados: mudanca });
    expect([filtro(pedido, "eq", "id"), filtro(pedido, "in", "status")]).toEqual(["c1", de]);
    expect(recarregar).toHaveBeenCalledWith({ queryKey: ["campaigns", "org-1"] });
  });

  it("terminou enquanto a pessoa clicava: diz, em vez de fingir que pausou", async () => {
    const { result } = montar(() => usePauseCampaign());
    await expect(result.current.mutateAsync("c1")).rejects.toThrow("Esta campanha já terminou de enviar.");
  });

  it("excluir uma que está saindo é recusado", async () => {
    const { result } = montar(() => useDeleteCampaign());
    await expect(result.current.mutateAsync("c1")).rejects.toThrow("Esta campanha está sendo enviada. Pause antes de excluir.");
    expect(servidor.pedidos[0]).toMatchObject({ tabela: "campaigns", acao: "delete" });
    expect(filtro(servidor.pedidos[0], "neq", "status")).toBe("sending");
  });
});

describe("useResultadoDaCampanha", () => {
  it("lê o resultado de quem já começou", async () => {
    servidor.chamar = () => [{ total: 3, enviadas: 2, motivos: [] }];
    const { result } = montar(() => useResultadoDaCampanha({ id: "c1", status: "completed", started_at: "2026-12-22T12:00:00Z" }));
    await waitFor(() => expect(result.current.data).toEqual({ total: 3, enviadas: 2, motivos: [] }));
    expect(servidor.chamadas).toEqual([["resultado_da_campanha", { p_campanha: "c1" }]]);
  });

  it("a que ainda não saiu não tem o que mostrar", () => {
    montar(() => useResultadoDaCampanha({ id: "c1", status: "draft", started_at: null }));
    montar(() => useResultadoDaCampanha(null));
    expect(servidor.chamadas).toEqual([]);
  });
});
