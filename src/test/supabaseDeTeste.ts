/**
 * O cliente do Supabase de mentira, para testar os hooks da tela:
 * `vi.mock("@/integrations/supabase/client", () => import("@/test/supabaseDeTeste"))`.
 * Guarda cada pedido e devolve o que o teste mandar, com as regras do servidor que já deram
 * defeito aqui: corta em 1.000 linhas, não lança (devolve o `error`) e o `single` sem linha é erro.
 */
export interface PedidoDeTeste {
  /** A tabela ou, na RPC, o nome da função do banco. */
  tabela: string;
  acao: "select" | "insert" | "update" | "upsert" | "delete" | "rpc";
  colunas?: string;
  dados?: unknown;
  /** O segundo argumento do upsert: `onConflict` e `ignoreDuplicates`. */
  opcoes?: { onConflict?: string; ignoreDuplicates?: boolean };
  /** Cada filtro como foi chamado: ["eq", "id", "1"]. */
  filtros: unknown[][];
}

/** O máximo que o PostgREST devolve por chamada. */
const CORTE = 1000;
const GRAVACOES = new Set(["insert", "update", "upsert", "delete"]);
const nada = (): unknown => [];

export const servidor = {
  pedidos: [] as PedidoDeTeste[],
  /** As edge functions e as RPCs chamadas, com o corpo. */
  chamadas: [] as [nome: string, corpo: unknown][],
  /** Os canais de tempo real abertos, pelo nome. */
  canais: [] as string[],
  /** Devolve as linhas, uma linha, um número (a contagem) ou um Error. Pode demorar (Promise). */
  responder: nada as (pedido: PedidoDeTeste) => unknown,
  /** O mesmo para as functions e as RPCs. */
  chamar: nada as (nome: string, corpo: unknown) => unknown,
  zerar() {
    servidor.pedidos = [];
    servidor.chamadas = [];
    servidor.canais = [];
    servidor.responder = nada;
    servidor.chamar = nada;
  },
  /** O que foi gravado numa tabela, na ordem. */
  gravados: (tabela: string, acao: PedidoDeTeste["acao"] = "insert") =>
    servidor.pedidos.filter((p) => p.tabela === tabela && p.acao === acao).map((p) => p.dados),
};

/** O valor do filtro: `filtro(p, "eq", "id")`. */
export const filtro = (p: PedidoDeTeste, metodo: string, coluna: string) =>
  p.filtros.find((f) => f[0] === metodo && f[1] === coluna)?.[2];

async function responderA(pedido: PedidoDeTeste, linhas: "todas" | "talvez" | "uma") {
  servidor.pedidos.push(pedido);
  if (pedido.acao === "rpc") servidor.chamadas.push([pedido.tabela, pedido.dados]);
  const r = await (pedido.acao === "rpc" ? servidor.chamar(pedido.tabela, pedido.dados) : servidor.responder(pedido));
  if (r instanceof Error) return { data: null, error: { message: r.message, code: (r as { code?: string }).code }, count: null };
  if (typeof r === "number" && pedido.acao !== "rpc") return { data: null, error: null, count: r };
  if (linhas !== "todas") {
    const linha = Array.isArray(r) ? r[0] ?? null : r ?? null;
    return linhas === "uma" && !linha
      ? { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" }, count: null }
      : { data: linha, error: null, count: null };
  }
  // A RPC pode devolver um valor só, que chega como está.
  if (pedido.acao === "rpc" && !Array.isArray(r)) return { data: r, error: null, count: null };
  const lista = Array.isArray(r) ? r : r ? [r] : [];
  const faixa = pedido.filtros.find((f) => f[0] === "range") as [string, number, number] | undefined;
  return { data: (faixa ? lista.slice(faixa[1], faixa[2] + 1) : lista).slice(0, CORTE), error: null, count: null };
}

function consulta(pedido: PedidoDeTeste): unknown {
  const esta: unknown = new Proxy({}, {
    get(_alvo, metodo: string) {
      if (metodo === "then") {
        return (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => responderA(pedido, "todas").then(ok, falha);
      }
      if (metodo === "maybeSingle") return () => responderA(pedido, "talvez");
      if (metodo === "single") return () => responderA(pedido, "uma");
      return (...args: unknown[]) => {
        if (metodo === "select") pedido.colunas = args[0] as string;
        else if (GRAVACOES.has(metodo)) Object.assign(pedido, { acao: metodo, dados: args[0], opcoes: args[1] });
        else pedido.filtros.push([metodo, ...args]);
        return esta;
      };
    },
  });
  return esta;
}

async function invoke(nome: string, { body }: { body?: unknown } = {}) {
  servidor.chamadas.push([nome, body]);
  const r = await servidor.chamar(nome, body);
  return r instanceof Error ? { data: null, error: r } : { data: r, error: null };
}

const canal = { on: () => canal, subscribe: () => canal };

export const supabase = {
  auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) },
  from: (tabela: string) => consulta({ tabela, acao: "select", filtros: [] }),
  rpc: (nome: string, dados?: unknown) => consulta({ tabela: nome, acao: "rpc", dados, filtros: [] }),
  functions: { invoke },
  channel: (nome: string) => {
    servidor.canais.push(nome);
    return canal;
  },
  removeChannel: () => Promise.resolve(),
};
