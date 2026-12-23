import type { AppRole, CrmRole } from "@/types/auth";
import type { RegrasDaEquipe } from "@/hooks/useRegrasDaEquipe";

/**
 * Os papéis da tela, um por pessoa, de quem vê mais para quem vê menos. No banco são
 * dois campos: o acesso (`admin` ou `member`) e a função no CRM. Quem grava os dois
 * juntos é a function `equipe`.
 */
export const PAPEIS = [
  { valor: "admin", rotulo: "Administrador", plural: "Administradores" },
  { valor: "diretor", rotulo: "Diretor", plural: "Diretores" },
  { valor: "gerente", rotulo: "Gerente", plural: "Gerentes" },
  { valor: "vendedor", rotulo: "Vendedor", plural: "Vendedores" },
] as const;

export type PapelDaEquipe = (typeof PAPEIS)[number]["valor"];

/** O administrador é administrador com qualquer função; membro sem função é vendedor. */
export function papelDe(p: { role?: AppRole | null; crm_role: CrmRole | null }): PapelDaEquipe {
  if (p.role === "admin") return "admin";
  return p.crm_role === "diretor" || p.crm_role === "gerente" ? p.crm_role : "vendedor";
}

export function rotuloDoPapel(papel: PapelDaEquipe): string {
  return PAPEIS.find((p) => p.valor === papel)!.rotulo;
}

/** O que cada papel vê, conforme as regras da equipe (as mesmas do banco). */
export function oQueVe(papel: PapelDaEquipe, { carteira, distribuicao }: RegrasDaEquipe): string {
  if (papel === "admin") return "Vê tudo e cuida das configurações.";
  if (papel === "diretor" || carteira === "todos") return "Vê os clientes de toda a empresa.";
  if (papel === "gerente") return "Vê os clientes do time dele e os que estão sem responsável.";
  return distribuicao === "fila" ? "Vê os clientes dele e os que estão sem responsável." : "Vê só os clientes dele.";
}
