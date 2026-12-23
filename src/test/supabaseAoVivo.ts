import { vi } from "vitest";

/**
 * O supabase do navegador, para os testes de hooks:
 * `vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseAoVivo"))`.
 * Cada leitura ou gravação vira um pedido que o teste responde, e o tempo real é avisado à mão.
 */
export interface PedidoDaTela {
  /** A tabela ou a função do banco. */
  de: string;
  args?: Record<string, unknown>;
  /** Cada passo como foi chamado: ["eq", "id", "1"]. */
  passos: [string, ...unknown[]][];
}
type Resposta = unknown;

interface Canal {
  topico: string;
  filtro: Record<string, unknown>;
  /** O canal abriu (ou voltou, na segunda vez). */
  entrar: () => void;
  /** Uma linha nova ou mudada. Sem nada: apagaram uma. */
  avisar: (linha?: object) => void;
}

const estado = {
  responder: (() => []) as (pedido: PedidoDaTela) => Resposta | Promise<Resposta>,
  canais: [] as Canal[],
};
export const pedidos: PedidoDaTela[] = [];

/** Devolve as linhas do pedido (ou uma promessa delas). Um Error vira o `error` da resposta. */
export const responderCom = (responder: typeof estado.responder) => void (estado.responder = responder);
export const pedidosDe = (de: string) => pedidos.filter((p) => p.de === de);
export const passo = (pedido: PedidoDaTela, nome: string) => pedido.passos.find(([metodo]) => metodo === nome)?.slice(1);
/** O canal aberto agora cujo nome começa assim. */
export const canal = (inicio: string): Canal => {
  const achado = estado.canais.find((c) => c.topico.startsWith(inicio));
  if (!achado) throw new Error(`Ninguém escuta ${inicio}. Abertos: ${estado.canais.map((c) => c.topico).join(", ") || "nenhum"}`);
  return achado;
};
export const canaisAbertos = () => estado.canais.map((c) => c.topico);

export function zerarSupabase() {
  estado.responder = () => [];
  estado.canais = [];
  pedidos.length = 0;
  supabase.functions.invoke.mockReset();
}

function pedir(de: string, args?: Record<string, unknown>) {
  const pedido: PedidoDaTela = { de, args, passos: [] };
  const mandar = async () => {
    pedidos.push(pedido);
    const r = await estado.responder(pedido);
    if (r instanceof Error) return { data: null, error: Object.assign(r, { code: (r as { code?: string }).code }) };
    const uma = pedido.passos.some(([m]) => m === "maybeSingle" || m === "single");
    return { data: uma ? (Array.isArray(r) ? r[0] ?? null : r ?? null) : r ?? null, error: null };
  };
  const elo: unknown = new Proxy({}, {
    get: (_alvo, metodo: string) => {
      if (metodo === "then") return (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => mandar().then(ok, erro);
      return (...valores: unknown[]) => {
        pedido.passos.push([metodo, ...valores]);
        return elo;
      };
    },
  });
  return elo;
}

export const supabase = {
  from: (tabela: string) => pedir(tabela),
  rpc: (nome: string, args?: Record<string, unknown>) => pedir(nome, args),
  functions: { invoke: vi.fn() },
  channel: (topico: string) => {
    const aberto = { topico, filtro: {}, entrar: () => {}, avisar: () => {} } as Canal;
    const api = {
      aberto,
      on: (_tipo: string, filtro: Record<string, unknown>, aoMudar: (aviso: { new: object }) => void) => {
        aberto.filtro = filtro;
        aberto.avisar = (linha = {}) => aoMudar({ new: linha });
        return api;
      },
      subscribe: (aoMudarDeEstado?: (estado: string) => void) => {
        aberto.entrar = () => aoMudarDeEstado?.("SUBSCRIBED");
        estado.canais.push(aberto);
        return api;
      },
    };
    return api;
  },
  removeChannel: (api: { aberto: Canal }) => {
    estado.canais = estado.canais.filter((c) => c !== api.aberto);
  },
};
