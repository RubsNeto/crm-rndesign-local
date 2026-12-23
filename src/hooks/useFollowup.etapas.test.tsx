// As etapas e as conversas do follow-up: o que vai para o banco e em que ordem ele devolve.
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { servidor } from "@/test/supabaseDeTeste";

vi.mock("@/hooks/useOrgId", () => ({ useOrgId: () => "org-1" }));
vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"));

import { nomeDaExecucao, useFollowupExecutions, useFollowupSteps, useSaveFollowupStep, type FollowupExecution } from "./useFollowup";

function montar<T>(hook: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

beforeEach(() => servidor.zerar());

it("a etapa é gravada com o modelo e as variáveis; sem eles, o banco fica como estava", async () => {
  const { result } = montar(() => useSaveFollowupStep());
  const variaveis = [{ fonte: "nome" as const, valor: "" }];
  await act(async () => {
    await result.current.mutateAsync({
      id: "e-1", delay_hours: 24, message_template: "Oi", order: 0,
      template_name: "oi", template_language: "pt_BR", template_variables: variaveis,
    });
    await result.current.mutateAsync({ delay_hours: 24, message_template: "", order: 1 });
  });
  expect(servidor.gravados("followup_steps", "update")).toEqual([{
    delay_hours: 24, message_template: "Oi", order: 0, template_name: "oi", template_language: "pt_BR", template_variables: variaveis,
  }]);
  expect(servidor.gravados("followup_steps")).toEqual([{ org_id: "org-1", delay_hours: 24, message_template: "", order: 1 }]);
});

it("as etapas vêm na ordem do envio, e as conversas com a próxima mensagem primeiro", async () => {
  const { result } = montar(() => [useFollowupSteps(), useFollowupExecutions()] as const);
  await waitFor(() => expect(result.current.every((q) => q.isSuccess)).toBe(true));
  const ordem = (tabela: string) => servidor.pedidos.find((p) => p.tabela === tabela)!.filtros.filter((f) => f[0] === "order").map((f) => f.slice(1));
  expect(ordem("followup_steps")).toEqual([["order"], ["created_at"], ["id"]]);
  expect(ordem("followup_executions")).toEqual([
    ["next_attempt_at", { ascending: true, nullsFirst: false }], ["updated_at", { ascending: false }],
  ]);
});

it("quem não mostra o telefone não aparece como um código", () => {
  const execucao = (conversation: Partial<NonNullable<FollowupExecution["conversation"]>> | null) => ({ conversation } as FollowupExecution);
  expect(nomeDaExecucao(execucao({ channel: "whatsapp", phone_number: "BR.13491208655302741918" }))).toBe("Contato do WhatsApp");
  expect(nomeDaExecucao(execucao(null))).toBe("Conversa removida");
});
