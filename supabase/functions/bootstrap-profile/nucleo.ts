// Núcleo da function bootstrap-profile, sem Deno e sem import remoto (testado em
// src/lib/cadastro.test.ts). Deixa a conta pronta para entrar:
//
// - a primeira conta que confirmou o e-mail vira a administradora. Quem decide é o
//   banco (criar_dono): ele enxerga as outras contas e se já há dados no CRM;
// - cria o perfil e o papel quando o gatilho do cadastro não criou (numa cópia
//   nova, o gatilho de auth.users só nasce depois da primeira conta);
// - aplica o convite que a pessoa trouxe no cadastro, se o e-mail já está
//   confirmado: ela entra aprovada, com papel, função e gerente. Com a aprovação
//   desligada, a conta nasce aprovada e sem função: o convite vale do mesmo jeito.
//
// Repetir é seguro. A pessoa só mexe na própria conta: o id e o e-mail vêm do
// token conferido no Auth, nunca do corpo do pedido.

import { EMAIL_MASTER } from "../_shared/acesso-master.ts";

export type Papel = "admin" | "member";

export interface Conta {
  id: string;
  email: string;
  nome: string;
  emailConfirmado: boolean;
  convite: string | null;
}

export interface PerfilDaConta {
  is_approved: boolean;
  is_active: boolean;
  /** Já tem função no CRM: gerente, vendedor ou diretor. */
  temFuncao: boolean;
}

/** Todas lançam no erro do banco. */
export interface PortasDaConta {
  perfil(id: string): Promise<PerfilDaConta | null>;
  papel(id: string): Promise<Papel | null>;
  /** true quando esta conta administra o CRM: a vaga era dela, ou outra aba da mesma pessoa chegou antes. */
  criarDono(conta: Conta): Promise<boolean>;
  /** `require_account_approval`; null quando a chave não existe. */
  exigeAprovacao(): Promise<boolean | null>;
  /** Não troca nada se o perfil já existir. */
  criarPerfil(conta: Conta, aprovado: boolean): Promise<void>;
  gravarPapel(id: string, papel: Papel): Promise<void>;
  /** true quando o convite valeu para esta conta. */
  aceitarConvite(convite: string, conta: Conta): Promise<boolean>;
}

export interface ContaPronta {
  created: boolean;
  isApproved: boolean;
  role: Papel;
}

export async function prepararConta(conta: Conta, portas: PortasDaConta): Promise<ContaPronta> {
  const existente = await portas.perfil(conta.id);
  let papel = existente ? await portas.papel(conta.id) : null;
  if (papel !== "admin" && conta.email.trim().toLowerCase() === EMAIL_MASTER && (await portas.criarDono(conta))) return { created: !existente, isApproved: true, role: "admin" };
  let aprovado = existente?.is_approved === true;
  let ativo = existente ? existente.is_active : true;

  if (!existente) {
    // Sem a chave, exige aprovação: é o que o gatilho do cadastro faz.
    aprovado = !((await portas.exigeAprovacao()) ?? true);
    await portas.criarPerfil(conta, aprovado);
    // Outra aba pode já ter aplicado o convite: um segundo papel por cima tiraria o de administrador.
    papel = await portas.papel(conta.id);
    if (!papel) {
      papel = "member";
      await portas.gravarPapel(conta.id, papel);
    }
    // Outro cadastro pode ter criado o perfil no meio do caminho: vale o do banco.
    const gravado = await portas.perfil(conta.id);
    if (gravado) {
      aprovado = gravado.is_approved;
      ativo = gravado.is_active;
    }
  } else if (!papel) {
    // O gatilho criou o perfil e falhou no papel.
    papel = "member";
    await portas.gravarPapel(conta.id, papel);
  }

  const faltaPapel = papel !== "admin" && existente?.temFuncao !== true;
  if (ativo && conta.convite && conta.emailConfirmado && (!aprovado || faltaPapel)) {
    const aceitou = await portas.aceitarConvite(conta.convite, conta);
    // Duas chamadas juntas: a segunda acha o convite já usado pela primeira. Vale o do banco.
    aprovado = aceitou || (await portas.perfil(conta.id))?.is_approved === true;
    if (aprovado) papel = (await portas.papel(conta.id)) ?? papel;
  }
  return { created: !existente, isApproved: aprovado, role: papel };
}
