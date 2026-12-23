import type { TomEstado } from "@/components/via";
import type { Contact, ContactStatus } from "@/hooks/useContacts";
import { telefoneNaTela } from "@/lib/telefone";

/** O status do contato no `Estado` do kit: a cor reforça, quem informa é o texto. */
export const TOM_DO_STATUS: Record<ContactStatus, TomEstado> = {
  lead: "neutro",
  prospect: "andamento",
  customer: "sucesso",
  churned: "erro",
};

/** Nome e sobrenome; sem nenhum dos dois, "Sem nome" (o contato que chegou só pelo WhatsApp). */
export function nomeDoContato(contato: Pick<Contact, "first_name" | "last_name">): string {
  return [contato.first_name, contato.last_name].filter(Boolean).join(" ").trim() || "Sem nome";
}

/** O telefone para ler: o do cadastro, ou o do WhatsApp quando só ele existe. */
export function telefoneDoContato(contato: Pick<Contact, "phone" | "whatsapp_phone">): string | null {
  const telefone = contato.phone || contato.whatsapp_phone;
  return telefone ? telefoneNaTela(telefone) : null;
}

/** "1 contato", "1.234 contatos". */
export function contagemDeContatos(n: number): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? "contato" : "contatos"}`;
}

/** "1 cliente", "1.234 clientes": quando se fala da carteira de alguém. */
export function quantosClientes(n: number): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? "cliente" : "clientes"}`;
}
