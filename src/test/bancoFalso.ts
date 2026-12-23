// Um banco de mentira para testar os módulos das edge functions: guarda cada pedido e
// devolve o que o teste mandar. As regras do banco de verdade são provadas em SQL.

// O tipo do cliente vem do pacote no app e de um endereço nas functions. Um arquivo de src/ não
// importa por endereço: a checagem de tipos do Lovable recusa, e o aviso aparece para quem usa o editor.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cliente = any;

export interface Pedido {
  tabela: string;
  acao: "select" | "insert" | "update" | "upsert" | "delete";
  dados: Record<string, unknown>;
  /** Cada filtro como foi chamado: ["eq", "id", "1"]. */
  filtros: unknown[][];
}

type Linha = object | object[] | null | undefined;
/** Devolve as linhas do pedido ou, para simular uma falha, um Error. */
export type Responder = (pedido: Pedido) => Linha | Error;

const FILTROS = ["eq", "neq", "in", "is", "not", "gt", "gte", "lt", "lte", "or", "order", "limit", "range"] as const;

export function bancoFalso(responder: Responder = () => null, funcoes: Record<string, (args: Record<string, unknown>) => unknown> = {}) {
  const pedidos: Pedido[] = [];
  const chamadas: [string, Record<string, unknown>][] = [];

  const from = (tabela: string) => {
    const pedido: Pedido = { tabela, acao: "select", dados: {}, filtros: [] };
    const terminar = async (uma: boolean) => {
      pedidos.push(pedido);
      const r = responder(pedido);
      if (r instanceof Error) return { data: null, error: { message: r.message, code: (r as { code?: string }).code } };
      return { data: uma ? (Array.isArray(r) ? r[0] ?? null : r ?? null) : r ?? [], error: null };
    };
    const consulta: Record<string, unknown> = {
      select: () => consulta,
      maybeSingle: () => terminar(true),
      single: () => terminar(true),
      then: (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => terminar(false).then(ok, erro),
    };
    for (const acao of ["insert", "update", "upsert", "delete"] as const) {
      consulta[acao] = (dados: Record<string, unknown> = {}) => { Object.assign(pedido, { acao, dados }); return consulta; };
    }
    for (const filtro of FILTROS) consulta[filtro] = (...args: unknown[]) => { pedido.filtros.push([filtro, ...args]); return consulta; };
    return consulta;
  };

  const rpc = async (nome: string, args: Record<string, unknown> = {}) => {
    chamadas.push([nome, args]);
    const r = funcoes[nome]?.(args) ?? null;
    return r instanceof Error ? { data: null, error: { message: r.message } } : { data: r, error: null };
  };

  return {
    admin: { from, rpc } as Cliente,
    pedidos,
    chamadas,
    /** O que foi gravado numa tabela, na ordem. */
    gravados: (tabela: string, acao: Pedido["acao"] = "insert") => pedidos.filter((p) => p.tabela === tabela && p.acao === acao).map((p) => p.dados),
  };
}
