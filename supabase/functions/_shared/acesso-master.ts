export const EMAIL_MASTER = "admin@example.com";
export const USUARIO_MASTER = "admin";
export const MSG_CADASTRO_RESTRITO = "O cadastro é exclusivo para o administrador e pessoas convidadas.";

export function emailDeLogin(usuario: string): string {
  const login = usuario.trim();
  return login.toLowerCase() === USUARIO_MASTER ? EMAIL_MASTER : login;
}
