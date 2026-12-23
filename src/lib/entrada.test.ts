import { beforeEach, describe, expect, it } from "vitest";
import { guardarMotivoDaEntrada, lerLinkDoEmail, motivoDaEntrada } from "./entrada";

const VENCIDO = "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
function abrir(endereco: string) {
  window.history.replaceState(null, "", endereco);
  lerLinkDoEmail();
}

beforeEach(() => guardarMotivoDaEntrada(null));

describe("lerLinkDoEmail", () => {
  it("link de confirmação vencido ou já usado: o Entrar diz por quê", () => {
    abrir(`/${VENCIDO}`);
    expect(motivoDaEntrada()).toBe("link");
  });

  it("na tela de senha nova, quem diz é ela", () => {
    abrir(`/auth/reset-password${VENCIDO}`);
    expect(motivoDaEntrada()).toBeNull();
  });

  it("a recusa sai do endereço (o cliente do Supabase encerraria a sessão a cada recarga), e o resto fica", () => {
    const aqui = () => window.location.pathname + window.location.search + window.location.hash;
    abrir(`/settings/team?aba=convites${VENCIDO}`);
    expect(aqui()).toBe("/settings/team?aba=convites");
    abrir("/#access_token=t&type=signup");
    expect(aqui()).toBe("/#access_token=t&type=signup");
  });

  it("endereço comum, e o link que deu certo, não dizem nada", () => {
    for (const endereco of ["/", "/auth", "/#access_token=t&type=signup", "/ajuda#erros"]) {
      abrir(endereco);
      expect(motivoDaEntrada(), endereco).toBeNull();
    }
  });
});
