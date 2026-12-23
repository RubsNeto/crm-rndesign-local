import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useCarteiraDe, useConvites, useTeamManagement } from "./useTeamManagement";

const banco = vi.hoisted(() => ({
  invoke: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, profile: { org_id: "org-1" } }) }));

/** Consulta encadeada: guarda os filtros e responde com o que o teste pôs em `respostas`. */
const consultas = vi.hoisted(() => ({
  feitas: [] as { tabela: string; filtros: unknown[][] }[],
  respostas: {} as Record<string, unknown>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: banco.invoke },
    from: (tabela: string) => {
      const registro = { tabela, filtros: [] as unknown[][] };
      const elo: Record<string, unknown> = {
        update: banco.update,
        insert: banco.insert,
        delete: banco.delete,
        then: (r: (v: unknown) => unknown) => {
          consultas.feitas.push(registro);
          return r(consultas.respostas[tabela] ?? { data: [], error: null });
        },
      };
      for (const f of ["select", "eq", "is", "order"]) {
        elo[f] = (...args: unknown[]) => {
          registro.filtros.push([f, ...args]);
          return elo;
        };
      }
      return elo;
    },
  },
}));

const comCliente = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidar = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { wrapper, invalidar };
};
function montar() {
  const { wrapper, invalidar } = comCliente();
  return { ...renderHook(() => useTeamManagement(), { wrapper }), invalidar };
}

beforeEach(() => {
  banco.invoke.mockReset();
  banco.invoke.mockResolvedValue({ data: { ok: true }, error: null });
  banco.update.mockReset();
  banco.insert.mockReset();
  banco.delete.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  consultas.feitas = [];
  consultas.respostas = {};
});

describe("useTeamManagement: mudanças passam pela function equipe", () => {
  it.each([
    ["approveMember", "u2", { acao: "aprovar", user_id: "u2" }, "Pessoa aprovada"],
    ["rejectMember", "u2", { acao: "rejeitar", user_id: "u2" }, "Cadastro rejeitado"],
    ["deactivateMember", { userId: "u2" }, { acao: "desativar", user_id: "u2" }, "Pessoa desativada"],
    ["reactivateMember", "u2", { acao: "reativar", user_id: "u2" }, "Pessoa reativada"],
    ["changeRole", { userId: "u2", papel: "gerente" }, { acao: "trocar_papel", user_id: "u2", papel: "gerente" }, "Papel atualizado"],
    ["setManager", { userId: "u2", gerenteId: null }, { acao: "gerente", user_id: "u2", gerente_id: null }, "Gerente atualizado"],
    ["setRodizio", { userId: "u2", participa: true }, { acao: "rodizio", user_id: "u2", participa: true }, "Agora recebe clientes do rodízio"],
    ["setAssignedChannels", { userId: "u2", channels: ["c1"] }, { acao: "canais", user_id: "u2", canais: ["c1"] }, "Canais atualizados"],
    ["cancelarConvite", "c1", { acao: "cancelar_convite", convite_id: "c1" }, "Convite cancelado"],
  ] as const)("%s chama equipe com o corpo do contrato", async (nome, arg, corpo, aviso) => {
    const { result } = montar();
    await act(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (result.current[nome] as any).mutateAsync(arg);
    });
    expect(banco.invoke).toHaveBeenCalledWith("equipe", { body: corpo });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(aviso));
    expect(banco.update).not.toHaveBeenCalled();
    expect(banco.insert).not.toHaveBeenCalled();
    expect(banco.delete).not.toHaveBeenCalled();
  });

  it("mostra a mensagem do servidor quando a function recusa", async () => {
    const resposta = new Response(JSON.stringify({ error: "Você é o único administrador. Promova outra pessoa antes de mudar o seu papel." }), { status: 403 });
    banco.invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(resposta) });
    const { result } = montar();
    await act(async () => {
      await result.current.changeRole.mutateAsync({ userId: "eu", papel: "vendedor" }).catch(() => undefined);
    });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Você é o único administrador. Promova outra pessoa antes de mudar o seu papel."),
    );
  });

  it("não chama a function para desativar a própria conta", async () => {
    const { result } = montar();
    await act(async () => {
      await result.current.deactivateMember.mutateAsync({ userId: "eu" }).catch(() => undefined);
    });
    expect(banco.invoke).not.toHaveBeenCalled();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Você não pode desativar sua própria conta."));
  });
});

describe("useTeamManagement: a lista da equipe", () => {
  it("pede só as pessoas da empresa (SEG-16)", async () => {
    consultas.respostas = { profiles: { data: [{ id: "u2" }], error: null }, user_roles: { data: [{ user_id: "u2", role: "admin" }], error: null } };
    const { result } = montar();
    await waitFor(() => expect(result.current.members).toEqual([{ id: "u2", role: "admin" }]));
    expect(consultas.feitas.find((c) => c.tabela === "profiles")!.filtros).toContainEqual(["eq", "org_id", "org-1"]);
  });

  it("com dois papéis gravados, vale o de administrador, em qualquer ordem", async () => {
    consultas.respostas = {
      profiles: { data: [{ id: "u2" }, { id: "u3" }], error: null },
      user_roles: { data: [{ user_id: "u2", role: "admin" }, { user_id: "u2", role: "member" }, { user_id: "u3", role: "member" }, { user_id: "u3", role: "admin" }], error: null },
    };
    const { result } = montar();
    await waitFor(() => expect(result.current.members).toEqual([{ id: "u2", role: "admin" }, { id: "u3", role: "admin" }]));
  });

  it("sem os papéis, é erro de leitura: o administrador não pode aparecer como membro", async () => {
    consultas.respostas = { profiles: { data: [{ id: "u2" }], error: null }, user_roles: { data: null, error: { message: "fora do ar" } } };
    const { result } = montar();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useTeamManagement: saída e repasse", () => {
  it("quem herda vai no pedido; null deixa sem responsável; sem escolha, a chave nem vai", async () => {
    const { result } = montar();
    await act(async () => {
      await result.current.deactivateMember.mutateAsync({ userId: "u2", herdeiro: "u3" });
      await result.current.deactivateMember.mutateAsync({ userId: "u2", herdeiro: null });
      await result.current.deactivateMember.mutateAsync({ userId: "u2" });
    });
    expect(banco.invoke.mock.calls.map(([, o]) => o.body)).toEqual([
      { acao: "desativar", user_id: "u2", herdeiro: "u3" },
      { acao: "desativar", user_id: "u2", herdeiro: null },
      { acao: "desativar", user_id: "u2" },
    ]);
  });

  it("o aviso diz o que mudou de responsável, e as telas abertas recarregam", async () => {
    banco.invoke.mockResolvedValue({ data: { ok: true, carteira: { contatos: 12, negocios: 1, conversas: 0 } }, error: null });
    const { result, invalidar } = montar();
    await act(async () => {
      await result.current.passarClientes.mutateAsync({ userId: "u2", herdeiro: "u3" });
    });
    expect(banco.invoke).toHaveBeenCalledWith("equipe", { body: { acao: "repassar", user_id: "u2", herdeiro: "u3" } });
    expect(toast.success).toHaveBeenCalledWith("Mudou de responsável: 12 clientes e 1 negócio aberto.");
    expect(invalidar).toHaveBeenCalledWith();
  });

  it("a contagem de antes da saída olha só o que está aberto e no nome da pessoa", async () => {
    consultas.respostas = {
      contacts: { count: 7, error: null }, deals: { count: 2, error: null },
      conversations: { count: 1, error: null }, activities: { count: null, error: null },
    };
    const { result } = renderHook(() => useCarteiraDe("u2"), { wrapper: comCliente().wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ contatos: 7, negocios: 2, conversas: 1, tarefas: 0 }));
    const de = (t: string) => consultas.feitas.find((c) => c.tabela === t)!.filtros;
    expect(de("deals")).toContainEqual(["eq", "status", "open"]);
    expect(de("contacts")).toContainEqual(["eq", "owner_id", "u2"]);
    expect(de("conversations")).toContainEqual(["eq", "assigned_to", "u2"]);
    expect(de("activities")).toContainEqual(["is", "completed_at", null]);
  });
});

describe("useTeamManagement: convites", () => {
  it("convidar devolve o id do convite, sem aviso (a janela mostra o link), e recarrega a lista", async () => {
    banco.invoke.mockResolvedValue({ data: { ok: true, convite: "c9" }, error: null });
    const { result, invalidar } = montar();
    let r: { convite?: string } = {};
    await act(async () => {
      r = await result.current.convidar.mutateAsync({ email: "ana@x.com", papel: "vendedor", gerenteId: "g1" });
    });
    expect(banco.invoke).toHaveBeenCalledWith("equipe", {
      body: { acao: "convidar", email: "ana@x.com", papel: "vendedor", gerente_id: "g1" },
    });
    expect(r.convite).toBe("c9");
    expect(toast.success).not.toHaveBeenCalled();
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["convites"] });
  });

  it("a lista traz só os que ninguém usou nem cancelou", async () => {
    const { result } = renderHook(() => useConvites(), { wrapper: comCliente().wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const { filtros } = consultas.feitas.find((c) => c.tabela === "convites")!;
    expect(filtros).toContainEqual(["is", "aceito_em", null]);
    expect(filtros).toContainEqual(["is", "cancelado_em", null]);
    expect(filtros).toContainEqual(["eq", "org_id", "org-1"]);
  });
});
