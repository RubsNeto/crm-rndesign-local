// Núcleo da function validate-signup, sem Deno e sem import remoto (testado em
// src/lib/cadastro.test.ts). Duas perguntas, as duas feitas sem login:
//
//   { convite }          a tela de cadastro abriu com um link de convite: devolve
//                        o e-mail, a empresa e quem convidou, para já preencher;
//   { email, convite? }  esse e-mail pode se cadastrar? E vai esperar um
//                        administrador liberar? Nem o domínio nem a espera valem
//                        para quem tem o convite certo.

import { idDoConvite, type ConviteLido } from "../_shared/convite.ts";
import { EMAIL_MASTER, MSG_CADASTRO_RESTRITO } from "../_shared/acesso-master.ts";

export const MSG_EMAIL = "E-mail inválido.";

export interface PortasDoCadastro {
  /** Já existe alguma conta? Sem nenhuma, o cadastro é o do administrador. Lança no erro do banco. */
  temConta(): Promise<boolean>;
  /** null se o convite não existe. Lança no erro do banco. */
  convite(id: string): Promise<ConviteLido | null>;
}

export interface RespostaDoCadastro {
  status: number;
  corpo: Record<string, unknown>;
}

const ok = (corpo: Record<string, unknown>): RespostaDoCadastro => ({ status: 200, corpo });

export async function conferirCadastro(entrada: unknown, portas: PortasDoCadastro): Promise<RespostaDoCadastro> {
  const e = entrada && typeof entrada === "object" ? (entrada as Record<string, unknown>) : {};
  const id = idDoConvite(e.convite);

  // Só o link: quem abriu ainda não escreveu nada.
  if (e.email === undefined && e.convite !== undefined) {
    const convite = id ? await portas.convite(id) : null;
    if (!convite) return ok({ convite: null });
    // Convite que não vale mais não mostra o e-mail nem quem convidou.
    if (convite.situacao !== "aberto") return ok({ convite: { situacao: convite.situacao } });
    return ok({ convite });
  }

  if (typeof e.email !== "string" || !e.email.includes("@")) {
    return { status: 400, corpo: { allowed: false, message: MSG_EMAIL } };
  }
  const email = e.email.trim().toLowerCase();

  if (!(await portas.temConta())) {
    return ok(email === EMAIL_MASTER ? { allowed: true, aprovacao: false } : { allowed: false, message: MSG_CADASTRO_RESTRITO });
  }
  if (id) {
    const convite = await portas.convite(id);
    if (convite?.situacao === "aberto" && convite.email.toLowerCase() === email) return ok({ allowed: true, aprovacao: false });
  }
  return ok({ allowed: false, message: MSG_CADASTRO_RESTRITO });
}
