/**
 * Por que a pessoa foi parar no Entrar sem ter pedido, dito uma vez na tela: a conta foi desativada, a
 * sessão terminou ou o link do e-mail não vale mais. E o link de senha nova, que também chega pelo endereço.
 */
export type MotivoDaEntrada = "desativada" | "sessao" | "link";

export const AVISO_DA_ENTRADA: Record<MotivoDaEntrada, string> = {
  desativada: "Sua conta foi desativada. Fale com quem administra o Flow CRM.",
  sessao: "Sua sessão terminou. Entre de novo.",
  link: "O link do e-mail já foi usado ou venceu. Entre com o seu e-mail e a sua senha: se ainda faltar confirmar, enviamos outro.",
};

const TELA_DE_SENHA_NOVA = "/auth/reset-password";
const CHAVE_SENHA_NOVA = "flowcrm:senha-nova";

let motivo: MotivoDaEntrada | null = null;
let tokenDaSenhaNova: string | null = null;

/**
 * Lê o que o link do e-mail pôs no endereço. Roda antes do app (client.tsx), porque o cliente do
 * Supabase apaga o endereço assim que o lê.
 *
 * A recusa sai daqui mesmo: se ficasse no endereço, o cliente encerraria a sessão de quem já está
 * dentro, nesta abertura e em cada recarga.
 */
export function lerLinkDoEmail(): void {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  tokenDaSenhaNova = hash.get("type") === "recovery" ? hash.get("access_token") : null;
  const venceu = hash.has("error") || hash.has("error_code");
  if (venceu) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  // A tela de senha nova já diz que o link não vale mais.
  motivo = venceu && window.location.pathname !== TELA_DE_SENHA_NOVA ? "link" : null;
}

export const motivoDaEntrada = (): MotivoDaEntrada | null => motivo;
/** `null`: a pessoa entrou, ou saiu porque quis. O aviso de antes não vale mais. */
export function guardarMotivoDaEntrada(novo: MotivoDaEntrada | null): void {
  motivo = novo;
}

/**
 * Esta sessão veio do link de senha nova? A de quem já estava dentro não serve: um link vencido aberto ao
 * lado dela trocaria a senha da conta errada. Vale nesta aba, para recarregar a página não perder o link.
 */
export function sessaoDaSenhaNova(sessao: { access_token: string; user: { id: string } } | null): boolean {
  if (!sessao) return false;
  try {
    if (tokenDaSenhaNova === sessao.access_token) sessionStorage.setItem(CHAVE_SENHA_NOVA, sessao.user.id);
    return sessionStorage.getItem(CHAVE_SENHA_NOVA) === sessao.user.id;
  } catch {
    return tokenDaSenhaNova === sessao.access_token; // navegação restrita: vale até recarregar
  }
}

export function esquecerSenhaNova(): void {
  tokenDaSenhaNova = null;
  try {
    sessionStorage.removeItem(CHAVE_SENHA_NOVA);
  } catch {
    // Nada guardado.
  }
}
