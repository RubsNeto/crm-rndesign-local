/**
 * A prévia do Lovable só abre para quem tem acesso ao projeto. Link para outra pessoa
 * (como o convite da equipe) precisa ser feito no endereço publicado.
 */
export function naPrevia(host: string = window.location.hostname): boolean {
  return /(^|\.)lovableproject(-dev)?\.com$/.test(host) || /^(id-)?preview--[^.]+\.lovable\.app$/.test(host);
}

/** O app dentro do editor do Lovable: <projeto>.lovableproject.com. */
const DENTRO_DO_EDITOR = /^https:\/\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.lovableproject\.com$/i;

/**
 * Para onde os e-mails do login devolvem a pessoa. O endereço de dentro do editor só responde com
 * o editor aberto: o link aberto depois daria 404. A prévia do mesmo projeto continua no ar.
 */
export function voltaDoEmail(rota: string, origem: string = window.location.origin): string {
  return `${origem.replace(DENTRO_DO_EDITOR, "https://id-preview--$1.lovable.app")}${rota}`;
}
