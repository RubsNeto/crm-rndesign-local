import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filtro, servidor, type PedidoDeTeste } from "@/test/supabaseDeTeste";
import { selecionarTudo, useApplyStarterKit, type KitInicial } from "./useStarterKit";

vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));
vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

type Linha = Record<string, unknown>;

/** As tabelas de verdade: o que o kit grava fica, e o repetido bate na chave única. */
let banco: Record<string, Linha[]>;
/** Devolve o erro do pedido, ou nada. */
let falhar: (p: PedidoDeTeste) => Error | undefined;
let clienteDeConsultas: QueryClient;

const gravaLinhas = (p: PedidoDeTeste) => p.acao === "upsert" || p.acao === "insert";
function responder(p: PedidoDeTeste): unknown {
  const erro = falhar(p);
  if (erro) return erro;
  if (p.acao === "select") return (banco[p.tabela] ?? []).filter((l) => l.org_id === filtro(p, "eq", "org_id"));
  if (!gravaLinhas(p)) return [];
  const tabela = (banco[p.tabela] ??= []);
  const chave = (p.opcoes?.onConflict ?? "id").split(",");
  const novas: Linha[] = [];
  for (const linha of [p.dados].flat() as Linha[]) {
    const atual = tabela.find((l) => chave.every((c) => l[c] === linha[c]));
    if (!atual) novas.push({ id: crypto.randomUUID(), ...linha });
    else if (!p.opcoes?.ignoreDuplicates) Object.assign(atual, linha);
  }
  tabela.push(...novas);
  return novas;
}

const kitNovo = (): KitInicial => ({
  automations: [
    { name: "Boas-vindas", description: "", trigger: { type: "contact_created" }, conditions: [], actions: [] },
    { name: "Proposta", description: "", trigger: { type: "deal_stage_changed" }, conditions: [], actions: [] },
  ],
  followup: { max_attempts: 5, on_limit_reached: "both", steps: [{ delay_hours: 24, message: "Oi" }, { delay_hours: 48, message: "Tudo bem?" }] },
  sequences: [{ name: "Boas-vindas", steps: [{ delay_days: 0, subject: "Oi", body_html: "<p>Oi</p>" }, { delay_days: 3, subject: "E aí", body_html: "<p>E aí</p>" }] }],
  email_templates: [{ name: "Proposta", subject: "Sua proposta", body_html: "<p>Segue</p>" }],
  whatsapp_templates: [{ name: "boas_vindas", category: "UTILITY", language: "pt_BR", body_text: "Oi", example_params: [] }],
  quick_replies: [{ shortcut: "preco", title: "Preço", content: "O preço é este." }],
});

function montar() {
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={clienteDeConsultas}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useApplyStarterKit(), { wrapper });
  return async (kit: KitInicial) => {
    let resposta: unknown;
    await act(async () => {
      resposta = await result.current.mutateAsync({ kit, selecao: selecionarTudo(kit) }).catch((e: unknown) => e);
    });
    return resposta;
  };
}

const quantos = () => Object.fromEntries(Object.entries(banco).map(([tabela, linhas]) => [tabela, linhas.length]));
const COMPLETO = {
  automations: 2, followup_configs: 1, followup_steps: 2, email_sequences: 1, email_sequence_steps: 2,
  email_templates: 3, whatsapp_template_drafts: 1, quick_replies: 1,
};
const TUDO_NOVO = { automations: 2, followup: 1, sequences: 1, email_templates: 1, whatsapp_templates: 1, quick_replies: 1 };

beforeEach(() => {
  servidor.zerar();
  servidor.responder = responder;
  banco = {};
  falhar = () => undefined;
  clienteDeConsultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("useApplyStarterKit", () => {
  it("grava tudo, com automações e sequências desligadas, e diz o que entrou", async () => {
    expect(await montar()(kitNovo())).toEqual(TUDO_NOVO);
    expect(quantos()).toEqual(COMPLETO);
    expect([...banco.automations, ...banco.email_sequences].map((l) => l.is_active)).toEqual([false, false, false]);
    expect(banco.followup_configs[0]).toMatchObject({ max_attempts: 5, on_limit_reached: "both" });
    expect(banco.followup_steps.map((p) => [p.order, p.delay_hours, p.message_template])).toEqual([[0, 24, "Oi"], [1, 48, "Tudo bem?"]]);
    expect(servidor.gravados("organizations", "update")).toEqual([{ starter_kit_applied_at: expect.any(String) }]);
  });

  it("os passos da sequência apontam para ela e para o próprio modelo, com nome sem travessão", async () => {
    await montar()(kitNovo());
    const [sequencia] = banco.email_sequences;
    expect(banco.email_sequence_steps.map((p) => p.sequence_id)).toEqual([sequencia.id, sequencia.id]);
    const nome = (id: unknown) => banco.email_templates.find((t) => t.id === id)?.name;
    expect(banco.email_sequence_steps.map((p) => nome(p.template_id))).toEqual(["Boas-vindas, etapa 1", "Boas-vindas, etapa 2"]);
  });

  it.each([
    ["automations", 2],
    ["followup_configs", 1],
    ["followup_steps", 1],
    ["email_sequences", 1],
    ["email_templates", 2],
    ["email_sequence_steps", 2],
    ["whatsapp_template_drafts", 1],
    ["quick_replies", 1],
  ])("falhou em %s (pedido %d): aplicar de novo grava só o que falta, sem repetir (ENT-13)", async (tabela, qual) => {
    const aplicar = montar();
    const kit = kitNovo();
    let vezes = 0;
    falhar = (p) => (p.tabela === tabela && gravaLinhas(p) && ++vezes === qual ? new Error("caiu a rede") : undefined);
    const erro = await aplicar(kit);
    expect(erro).toMatchObject({ message: "Só uma parte do kit entrou. Toque em Aplicar de novo: entra só o que falta.", causa: { message: "caiu a rede" } });
    // Parte entrou: a organização já conta como quem aplicou um kit.
    expect(servidor.gravados("organizations", "update")).toHaveLength(1);

    await aplicar(kit);
    expect(quantos()).toEqual(COMPLETO);
  });

  it("falhou antes de gravar qualquer coisa: o erro é o do servidor, e nada fica marcado", async () => {
    falhar = (p) => (p.tabela === "automations" ? new Error("sem permissão") : undefined);
    expect(await montar()(kitNovo())).toMatchObject({ message: "sem permissão" });
    expect(servidor.gravados("organizations", "update")).toEqual([]);
  });

  it("um kit novo cria itens adicionais", async () => {
    const aplicar = montar();
    await aplicar(kitNovo());
    await aplicar(kitNovo());
    expect(banco.automations).toHaveLength(4);
    expect(banco.email_sequences).toHaveLength(2);
  });

  it.each([
    ["ligada", [{ id: "c", org_id: "org-1", is_active: true, max_attempts: 3 }], []],
    ["com passos e desligada", [{ id: "c", org_id: "org-1", is_active: false, max_attempts: 3 }], [{ id: "p", org_id: "org-1", message_template: "O meu" }]],
    ["ligada e com passos", [{ id: "c", org_id: "org-1", is_active: true, max_attempts: 3 }], [{ id: "p", org_id: "org-1", message_template: "O meu" }]],
  ])("a cadência que já existe, %s, fica como está (CFG-1)", async (_caso, config, passos) => {
    banco = { followup_configs: structuredClone(config), followup_steps: structuredClone(passos) };
    expect(await montar()(kitNovo())).toEqual({ ...TUDO_NOVO, followup: 0 });
    expect(banco.followup_configs).toEqual(config);
    expect(banco.followup_steps).toEqual(passos);
    expect(servidor.pedidos.filter((p) => p.acao === "delete")).toEqual([]);
  });

  it("só a configuração, desligada e sem passos, não impede: recebe o limite do kit e ninguém liga nem desliga nada", async () => {
    banco = { followup_configs: [{ id: "c", org_id: "org-1", is_active: false, max_attempts: 3 }] };
    expect(await montar()(kitNovo())).toEqual(TUDO_NOVO);
    expect(banco.followup_configs).toEqual([{ id: "c", org_id: "org-1", is_active: false, max_attempts: 5, on_limit_reached: "both" }]);
    expect(servidor.gravados("followup_configs", "upsert")).toEqual([{ org_id: "org-1", max_attempts: 5, on_limit_reached: "both" }]);
    expect(banco.followup_steps).toHaveLength(2);
  });

  it.each(["followup_configs", "followup_steps"])("sem conseguir ler %s, não grava follow-up nenhum", async (tabela) => {
    falhar = (p) => (p.tabela === tabela && p.acao === "select" ? new Error("caiu a rede") : undefined);
    expect(await montar()(kitNovo())).toMatchObject({ causa: { message: "caiu a rede" } });
    expect(servidor.gravados("followup_configs", "upsert")).toEqual([]);
    expect(servidor.gravados("followup_steps", "insert")).toEqual([]);
  });

  it("a resposta rápida do mesmo atalho e o rascunho do mesmo nome ficam como estão", async () => {
    const minha = { id: "r", org_id: "org-1", shortcut: "preco", message: "A minha resposta" };
    const enviado = { id: "t", org_id: "org-1", name: "boas_vindas", status: "submitted", body_text: "O meu texto" };
    banco = { quick_replies: [{ ...minha }], whatsapp_template_drafts: [{ ...enviado }] };
    expect(await montar()(kitNovo())).toEqual({ ...TUDO_NOVO, whatsapp_templates: 0, quick_replies: 0 });
    expect(banco.quick_replies).toEqual([minha]);
    expect(banco.whatsapp_template_drafts).toEqual([enviado]);
  });

  it.each(["dá certo", "falha no meio"])("quando %s, as telas releem o que entrou", async (caso) => {
    if (caso === "falha no meio") falhar = (p) => (p.tabela === "quick_replies" ? new Error("caiu a rede") : undefined);
    clienteDeConsultas.setQueryData(["automations", "org-1"], []);
    clienteDeConsultas.setQueryData(["followup-steps", "org-1"], []);
    await montar()(kitNovo());
    await waitFor(() => {
      for (const chave of ["automations", "followup-steps"]) {
        expect(clienteDeConsultas.getQueryState([chave, "org-1"])?.isInvalidated).toBe(true);
      }
    });
  });
});
