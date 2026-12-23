// Núcleo da function equipe (achado S11), sem Deno e sem import remoto: as
// regras de quem o admin pode convidar, aprovar, rejeitar, desativar, reativar,
// mudar de papel, de gerente e de canais. O index.ts liga as portas ao banco e
// ao Auth; o teste (src/lib/equipe.test.ts) usa portas falsas.
//
// Antes a tela gravava direto em profiles e user_roles: desativar não tirava
// a sessão nem bloqueava o login. Agora:
// - só admin ativo chama (o index.ts confere com usuarioAtivo + exigirAdmin);
// - o alvo precisa ser da mesma empresa (senão 404, sem dizer se existe);
// - ninguém desativa nem rejeita a si mesmo, e o único admin não se rebaixa;
// - o banco é gravado antes do Auth: se o bloqueio falhar, repetir é seguro;
// - o que muda mais de uma tabela (papel e função, saída com repasse, convite)
//   é uma função do banco: ou grava tudo ou nada.

import type { UsuarioAtivo } from "../_shared/usuario.ts";
import { idDoConvite } from "../_shared/convite.ts";

export const ACOES = [
  "aprovar", "rejeitar", "desativar", "reativar", "trocar_papel", "canais",
  "gerente", "rodizio", "repassar", "convidar", "cancelar_convite",
] as const;
export type AcaoEquipe = (typeof ACOES)[number];

/** Os papéis da tela: um só por pessoa. */
export const PAPEIS = ["admin", "diretor", "gerente", "vendedor"] as const;
export type PapelDaEquipe = (typeof PAPEIS)[number];
export type FuncaoNoCRM = "diretor" | "gerente" | "agente";
export interface PapelNoBanco {
  papel: "admin" | "member";
  crmRole: FuncaoNoCRM | null;
}

/** O papel da tela em papel de acesso e função no CRM. */
export function papelNoBanco(papel: PapelDaEquipe): PapelNoBanco {
  if (papel === "admin") return { papel: "admin", crmRole: null };
  return { papel: "member", crmRole: papel === "vendedor" ? "agente" : papel };
}

export const MAX_CANAIS = 20;
export const MAX_TAMANHO_CANAL = 40;
export const MAX_EMAIL = 255;
/** ~100 anos: o Auth não tem "para sempre". */
export const BAN_BLOQUEIO = "876000h";
export const BAN_LIBERA = "none";

export const MSG_ENTRADA = "Pedido inválido.";
export const MSG_ACAO = "Ação desconhecida.";
export const MSG_PAPEL = "Escolha o papel: administrador, diretor, gerente ou vendedor.";
export const MSG_CANAIS = `Escolha até ${MAX_CANAIS} canais, cada um com até ${MAX_TAMANHO_CANAL} caracteres.`;
export const MSG_EMAIL = "Escreva o e-mail da pessoa, como nome@empresa.com.br.";
export const MSG_GERENTE = "Escolha um gerente ativo da equipe.";
export const MSG_SI_GERENTE = "Uma pessoa não pode ser gerente dela mesma.";
export const MSG_HERDEIRO = "Escolha quem fica com os clientes.";
export const MSG_RODIZIO = "Diretor e gerente não recebem leads do rodízio. Troque o papel da pessoa primeiro.";
export const MSG_CONVITE = "Este convite não está mais aberto.";
export const MSG_OUTRA_ORG = "Não achei essa pessoa na sua empresa.";
export const MSG_SI_DESATIVAR = "Você não pode desativar a sua própria conta.";
export const MSG_SI_REJEITAR = "Você não pode rejeitar a sua própria conta.";
export const MSG_UNICO_ADMIN = "Você é o único administrador. Promova outra pessoa antes de mudar o seu papel.";
export const MSG_BANCO = "Não deu para atualizar a conta agora. Tente de novo em instantes.";
export const MSG_AUTH_BLOQUEAR = "A conta foi atualizada, mas não deu para bloquear o login. Tente de novo.";
export const MSG_AUTH_LIBERAR = "A conta foi atualizada, mas não deu para liberar o login. Tente de novo.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** Recusa do banco com texto escrito para a pessoa (vai para a tela como veio). */
export class RecusaDaEquipe extends Error {}

export interface CamposPerfil {
  is_active?: boolean;
  is_approved?: boolean;
  assigned_channels?: string[];
  manager_id?: string | null;
  crm_role?: FuncaoNoCRM | null;
}

export interface Alvo {
  orgId: string | null;
  ativo: boolean;
  aprovado: boolean;
  funcao: FuncaoNoCRM | null;
}

/** Quantos registros mudaram de dono (o retorno de `repassar_carteira`). */
export type Repasse = Record<string, number>;

/** Todas lançam no erro do banco; `RecusaDaEquipe` quando a mensagem é para a pessoa. */
export interface PortasEquipe {
  /** null se não há perfil. */
  alvo(userId: string): Promise<Alvo | null>;
  /** Quantos admins ativos a empresa tem. */
  adminsAtivos(orgId: string): Promise<number>;
  /** Grava no perfil do alvo (filtrado pela empresa). false se nenhuma linha mudou. */
  atualizarPerfil(userId: string, orgId: string, campos: CamposPerfil): Promise<boolean>;
  aprovar(orgId: string, userId: string): Promise<void>;
  definirPapel(orgId: string, userId: string, papel: PapelNoBanco): Promise<void>;
  /** Desativa e, com `repassar`, entrega a carteira a `para` (null: sem responsável). */
  tirarDaEquipe(orgId: string, userId: string, repassar: boolean, para: string | null): Promise<Repasse | null>;
  repassar(orgId: string, de: string, para: string | null): Promise<Repasse>;
  /** Devolve o id do convite. */
  convidar(orgId: string, por: string, email: string, papel: PapelNoBanco, gerente: string | null): Promise<string>;
  criarContaConvidada(convite: string, email: string, nome: string, senha: string): Promise<void>;
  /** false se o convite não está aberto. */
  cancelarConvite(orgId: string, convite: string): Promise<boolean>;
  /** ban_duration no Auth. "sumiu" quando o usuário não existe mais lá. Lança se o Auth falhou. */
  banir(userId: string, duracao: string): Promise<"ok" | "sumiu">;
}

export interface RespostaEquipe {
  status: number;
  corpo: Record<string, unknown>;
}

const erro = (status: number, mensagem: string): RespostaEquipe => ({ status, corpo: { error: mensagem } });
const OK: RespostaEquipe = { status: 200, corpo: { ok: true } };

type Pedido =
  | { acao: "convidar"; email: string; papel: PapelNoBanco; gerente: string | null; nome?: string; senhaInicial?: string }
  | { acao: "cancelar_convite"; convite: string }
  | { acao: "aprovar" | "rejeitar" | "reativar"; userId: string }
  | { acao: "desativar"; userId: string; repassar: boolean; herdeiro: string | null }
  | { acao: "repassar"; userId: string; herdeiro: string | null }
  | { acao: "trocar_papel"; userId: string; papel: PapelNoBanco }
  | { acao: "gerente"; userId: string; gerente: string | null }
  | { acao: "rodizio"; userId: string; participa: boolean }
  | { acao: "canais"; userId: string; canais: string[] };

const uuidOuNulo = (v: unknown): string | null | undefined =>
  v === null ? null : typeof v === "string" && UUID.test(v) ? v.toLowerCase() : undefined;

function lerPapel(v: unknown): PapelNoBanco | null {
  return typeof v === "string" && (PAPEIS as readonly string[]).includes(v) ? papelNoBanco(v as PapelDaEquipe) : null;
}

/** Confere o corpo do pedido; devolve o pedido ou a resposta de erro (400). */
export function lerPedido(entrada: unknown): Pedido | RespostaEquipe {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return erro(400, MSG_ENTRADA);
  const e = entrada as Record<string, unknown>;
  if (typeof e.acao !== "string" || !(ACOES as readonly string[]).includes(e.acao)) return erro(400, MSG_ACAO);
  const acao = e.acao as AcaoEquipe;

  if (acao === "convidar") {
    const email = typeof e.email === "string" ? e.email.trim().toLowerCase() : "";
    if (!EMAIL.test(email) || email.length > MAX_EMAIL) return erro(400, MSG_EMAIL);
    const papel = lerPapel(e.papel);
    if (!papel) return erro(400, MSG_PAPEL);
    const gerente = uuidOuNulo(e.gerente_id ?? null);
    if (gerente === undefined) return erro(400, MSG_GERENTE);
    // Só vendedor tem gerente.
    if (e.senha_inicial !== undefined) {
      const nome = typeof e.nome === "string" ? e.nome.trim() : "";
      const senha = e.senha_inicial;
      if (nome.length < 3 || nome.length > 100 || typeof senha !== "string" || Array.from(senha).length < 6 ||
          new TextEncoder().encode(senha).length > 72) return erro(400, "Informe o nome e uma senha inicial com pelo menos 6 caracteres.");
      return { acao, email, papel, gerente: papel.crmRole === "agente" ? gerente : null, nome, senhaInicial: senha };
    }
    return { acao, email, papel, gerente: papel.crmRole === "agente" ? gerente : null };
  }
  if (acao === "cancelar_convite") {
    const convite = idDoConvite(e.convite_id);
    return convite ? { acao, convite } : erro(400, MSG_ENTRADA);
  }

  if (typeof e.user_id !== "string" || !UUID.test(e.user_id)) return erro(400, MSG_ENTRADA);
  const userId = e.user_id.toLowerCase();

  switch (acao) {
    case "trocar_papel": {
      const papel = lerPapel(e.papel);
      return papel ? { acao, userId, papel } : erro(400, MSG_PAPEL);
    }
    case "canais": {
      const c = e.canais;
      if (!Array.isArray(c) || c.length > MAX_CANAIS) return erro(400, MSG_CANAIS);
      if (!c.every((x) => typeof x === "string" && x.length > 0 && x.length <= MAX_TAMANHO_CANAL)) {
        return erro(400, MSG_CANAIS);
      }
      // Repetido não muda nada: grava uma vez só.
      return { acao, userId, canais: [...new Set(c as string[])] };
    }
    case "gerente": {
      const gerente = uuidOuNulo(e.gerente_id);
      if (gerente === undefined) return erro(400, MSG_GERENTE);
      if (gerente === userId) return erro(400, MSG_SI_GERENTE);
      return { acao, userId, gerente };
    }
    case "rodizio":
      return typeof e.participa === "boolean" ? { acao, userId, participa: e.participa } : erro(400, MSG_ENTRADA);
    case "desativar": {
      // Sem `herdeiro`, os clientes continuam no nome de quem sai.
      if (e.herdeiro === undefined) return { acao, userId, repassar: false, herdeiro: null };
      const herdeiro = uuidOuNulo(e.herdeiro);
      if (herdeiro === undefined || herdeiro === userId) return erro(400, MSG_HERDEIRO);
      return { acao, userId, repassar: true, herdeiro };
    }
    case "repassar": {
      const herdeiro = uuidOuNulo(e.herdeiro);
      if (herdeiro === undefined || herdeiro === userId) return erro(400, MSG_HERDEIRO);
      return { acao, userId, herdeiro };
    }
    default:
      return { acao, userId };
  }
}

/** Bloqueia ou libera o login; usuário que sumiu do Auth conta como feito. */
async function mexerNoLogin(
  portas: PortasEquipe, userId: string, bloquear: boolean, feito: RespostaEquipe = OK,
): Promise<RespostaEquipe> {
  try {
    await portas.banir(userId, bloquear ? BAN_BLOQUEIO : BAN_LIBERA);
    return feito;
  } catch {
    return erro(500, bloquear ? MSG_AUTH_BLOQUEAR : MSG_AUTH_LIBERAR);
  }
}

/** Executa a ação do admin `ator` (já conferido como admin ativo). */
export async function executarEquipe(
  ator: UsuarioAtivo,
  entrada: unknown,
  portas: PortasEquipe,
): Promise<RespostaEquipe> {
  if (!ator.ehAdmin) return erro(403, "Só administradores podem fazer isso.");
  const pedido = lerPedido(entrada);
  if ("status" in pedido) return pedido;
  if ((pedido.acao === "convidar" || pedido.acao === "trocar_papel") && pedido.papel.papel === "admin") {
    return erro(403, "O papel de administrador é reservado à conta master.");
  }
  const org = ator.orgId;

  try {
    if (pedido.acao === "convidar") {
      const convite = await portas.convidar(org, ator.userId, pedido.email, pedido.papel, pedido.gerente);
      if (pedido.senhaInicial && pedido.nome) {
        try {
          await portas.criarContaConvidada(convite, pedido.email, pedido.nome, pedido.senhaInicial);
        } catch (e) {
          await portas.cancelarConvite(org, convite).catch(() => false);
          throw e;
        }
        return OK;
      }
      return { status: 200, corpo: { ok: true, convite } };
    }
    if (pedido.acao === "cancelar_convite") {
      return (await portas.cancelarConvite(org, pedido.convite)) ? OK : erro(404, MSG_CONVITE);
    }

    const { userId } = pedido;
    const ehEle = userId === ator.userId.toLowerCase();
    if (ehEle && pedido.acao === "desativar") return erro(403, MSG_SI_DESATIVAR);
    if (ehEle && pedido.acao === "rejeitar") return erro(403, MSG_SI_REJEITAR);

    const alvo = await portas.alvo(userId);
    if (!alvo || alvo.orgId !== org) return erro(404, MSG_OUTRA_ORG);
    const gravar = async (campos: CamposPerfil): Promise<RespostaEquipe | null> =>
      (await portas.atualizarPerfil(userId, org, campos)) ? null : erro(404, MSG_OUTRA_ORG);

    switch (pedido.acao) {
      case "aprovar":
        await portas.aprovar(org, userId);
        // Quem foi recusado antes está com o login bloqueado.
        return alvo.ativo ? OK : await mexerNoLogin(portas, userId, false);
      case "canais":
        return (await gravar({ assigned_channels: pedido.canais })) ?? OK;
      case "trocar_papel":
        if (ehEle && pedido.papel.papel === "member" && (await portas.adminsAtivos(org)) <= 1) {
          return erro(403, MSG_UNICO_ADMIN);
        }
        await portas.definirPapel(org, userId, pedido.papel);
        return OK;
      case "gerente": {
        if (pedido.gerente) {
          const g = await portas.alvo(pedido.gerente);
          if (!g || g.orgId !== org || !g.ativo || g.funcao !== "gerente") return erro(400, MSG_GERENTE);
        }
        return (await gravar({ manager_id: pedido.gerente })) ?? OK;
      }
      case "rodizio":
        // É escolha do administrador sobre a conta de administrador: vendedor sempre recebe.
        if (alvo.funcao === "diretor" || alvo.funcao === "gerente") return erro(400, MSG_RODIZIO);
        return (await gravar({ crm_role: pedido.participa ? "agente" : null })) ?? OK;
      case "rejeitar":
        return (await gravar({ is_active: false, is_approved: false })) ?? (await mexerNoLogin(portas, userId, true));
      case "desativar": {
        const carteira = await portas.tirarDaEquipe(org, userId, pedido.repassar, pedido.herdeiro);
        return await mexerNoLogin(portas, userId, true, { status: 200, corpo: { ok: true, carteira } });
      }
      case "repassar":
        return { status: 200, corpo: { ok: true, carteira: await portas.repassar(org, userId, pedido.herdeiro) } };
      case "reativar":
        return (await gravar({ is_active: true })) ?? (await mexerNoLogin(portas, userId, false));
    }
  } catch (e) {
    if (e instanceof RecusaDaEquipe) return erro(400, e.message);
    return erro(500, MSG_BANCO);
  }
}
