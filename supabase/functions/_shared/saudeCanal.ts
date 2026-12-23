// O provedor ainda entrega as mensagens desta conta? Cada um responde do seu jeito.
// Aqui a resposta vira uma só: em ordem, fora do ar (com o motivo) ou null, quando
// não deu para saber.
//
// Antes o CRM só descobria a queda pelo cliente que reclamava: o painel seguia
// dizendo "Conectada" e a IA "parava de responder".
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { GRAPH_API, ZERNIO_API, type CredenciaisEvolution, type CredenciaisMeta, type CredenciaisZernio } from "./canal.ts";
import { rotaDaInstancia, TEMPO_CONTROLE_MS } from "./evolution.ts";
import { listaDe, no } from "./mensagemDaConversa.ts";

export interface EstadoDaConta {
  estado: "ok" | "desconectada";
  motivo: string | null;
  /** Falso quando a falha pode ser passageira: só vale na segunda conferência seguida. */
  certo: boolean;
}

type Buscar = typeof fetch;
type Resposta = { status: number; corpo: unknown };

export const EM_ORDEM: EstadoDaConta = { estado: "ok", motivo: null, certo: true };
const caiu = (motivo: string, certo = true): EstadoDaConta => ({ estado: "desconectada", motivo, certo });

/** O banco decide se é queda nova e avisa os administradores, uma vez por queda. */
export async function gravarEstado(admin: SupabaseClient, contaId: string, e: EstadoDaConta): Promise<void> {
  const { error } = await admin.rpc("registrar_estado_do_canal", { p_conta: contaId, p_estado: e.estado, p_motivo: e.motivo, p_certo: e.certo });
  if (error) console.error(`[saude] conta ${contaId}: ${error.message}`);
}

/** null quando o provedor nem respondeu. */
async function perguntar(buscar: Buscar, url: string, headers: Record<string, string>): Promise<Resposta | null> {
  try {
    const resp = await buscar(url, { headers, signal: AbortSignal.timeout(TEMPO_CONTROLE_MS) });
    return { status: resp.status, corpo: await resp.json().catch(() => null) };
  } catch {
    return null;
  }
}

/** A Evolution avisa a queda na hora, com o código do WhatsApp. Fora destes, ela mesma reconecta. */
export function quedaDaEvolution(codigo: unknown): EstadoDaConta {
  switch (Number(codigo)) {
    case 401: return caiu("O aparelho foi desconectado no WhatsApp do celular. Leia o QR Code de novo.");
    case 402:
    case 403:
    case 406: return caiu("O WhatsApp bloqueou este número.");
    default: return caiu("A conexão com o WhatsApp caiu.", false);
  }
}

export async function conferirEvolution(buscar: Buscar, c: CredenciaisEvolution): Promise<EstadoDaConta> {
  const r = await perguntar(buscar, rotaDaInstancia(c.server_url, "/instance/connectionState", c.instance_name), { apikey: c.api_key });
  if (!r) return caiu("O servidor Evolution não respondeu. Confira se ele está no ar.", false);
  if (r.status === 401 || r.status === 403) return caiu("O servidor Evolution recusou a chave. Reconecte com a chave atual.");
  // Servidor reiniciando também responde 404: só vale quando é a Evolution que diz
  // que a instância não existe.
  if (r.status === 404 && /does not exist/i.test(JSON.stringify(r.corpo ?? ""))) {
    return caiu("Este número não existe mais no servidor Evolution. Conecte de novo.");
  }
  const estado = no(no(r.corpo)?.instance)?.state;
  if (r.status === 200 && estado === "open") return EM_ORDEM;
  if (r.status === 200 && estado) return caiu("O número saiu da conexão. Leia o QR Code de novo.", false);
  return caiu(`O servidor Evolution não está respondendo direito (${r.status}).`, false);
}

/** Códigos em que a Meta diz que o acesso não serve mais. 190 é vencido; os outros, sem permissão. */
const SEM_PERMISSAO = new Set([3, 10, 100, 200, 283]);

export async function conferirMeta(buscar: Buscar, c: Pick<CredenciaisMeta, "phone_number_id" | "access_token">): Promise<EstadoDaConta | null> {
  const r = await perguntar(buscar, `${GRAPH_API}/${c.phone_number_id}?fields=id,display_phone_number`, { Authorization: `Bearer ${c.access_token}` });
  if (r?.status === 200) return EM_ORDEM;
  const codigo = Number(no(no(r?.corpo)?.error)?.code);
  if (codigo === 190) return caiu("O acesso da Meta venceu. Gere um token permanente e reconecte.");
  if (SEM_PERMISSAO.has(codigo)) return caiu("O acesso da Meta não alcança mais este número. Confira o token e reconecte.");
  // Limite de chamadas ou Meta fora do ar: não é a conta que caiu.
  return null;
}

export interface ContasNoZernio {
  recusada: boolean;
  contas: Map<string, { ativa: boolean; reconectar: boolean }>;
}

const PAGINAS_DO_ZERNIO = 20;

/** null quando a lista não veio inteira: conta que falta nela pode só não ter chegado. */
export async function listarContasNoZernio(buscar: Buscar, c: Pick<CredenciaisZernio, "api_key" | "profile_id">): Promise<ContasNoZernio | null> {
  const contas: ContasNoZernio["contas"] = new Map();
  let cursor: string | null = null;
  for (let pagina = 0; pagina < PAGINAS_DO_ZERNIO; pagina++) {
    const busca = new URLSearchParams({ profileId: c.profile_id, limit: "500", ...(cursor ? { cursor } : {}) });
    const r = await perguntar(buscar, `${ZERNIO_API}/accounts?${busca}`, { Authorization: `Bearer ${c.api_key}` });
    if (r?.status === 401) return { recusada: true, contas };
    const corpo = no(r?.corpo);
    if (r?.status !== 200 || !Array.isArray(corpo?.accounts)) return null;
    for (const a of listaDe(corpo.accounts)) {
      contas.set(String(a._id ?? a.id ?? ""), { ativa: a.isActive !== false, reconectar: a.needsReconnection === true });
    }
    const proximo = no(corpo.pagination)?.nextCursor;
    if (typeof proximo !== "string" || !proximo) return { recusada: false, contas };
    cursor = proximo;
  }
  return null;
}

export function estadoNoZernio(lista: ContasNoZernio, contaNoZernio: string): EstadoDaConta {
  if (lista.recusada) return caiu("O Zernio recusou a chave. Confira a API Key e salve de novo.");
  const conta = lista.contas.get(contaNoZernio);
  if (!conta) return caiu("Esta conta foi removida do Zernio.");
  if (conta.reconectar) return caiu("O Zernio pede para reconectar esta conta.");
  if (!conta.ativa) return caiu("Esta conta está inativa no Zernio.");
  return EM_ORDEM;
}

/** O Zernio avisa na hora (account.disconnected), com o motivo dele em inglês. */
export const quedaNoZernio = (tipo: unknown): EstadoDaConta =>
  caiu(tipo === "intentional" ? "Esta conta foi desconectada no painel do Zernio." : "O Zernio perdeu o acesso a esta conta.");
