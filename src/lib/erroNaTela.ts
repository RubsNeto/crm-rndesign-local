/**
 * O texto de erro que vai para a tela (toast, aviso, campo). A frase que o nosso código já escreve
 * para a pessoa (em português, sem termo técnico) passa como veio; a crua (do banco, da API, em
 * inglês, com HTTP ou nome de função) fica só no console e a tela mostra o `padrao`, que diz o que
 * falhou e o que fazer ("Não foi possível salvar o contato. Tente de novo.").
 *
 * `prefixo` diz o que falhou antes da frase nossa quando ela é só o motivo
 * ("Não foi possível excluir: sem permissão").
 */
export function textoDoErro(erro: unknown, padrao: string, prefixo?: string): string {
  const nosso = traduzir(erro, padrao, amigavel);
  return nosso.daPessoa && prefixo ? `${prefixo}: ${nosso.texto}` : nosso.texto;
}

/**
 * O mesmo nas telas de quem liga outro sistema ao CRM (webhooks, receita, ERP, servidor da
 * Evolution): ali "HTTP 404", "JSON" e "https://" dizem o que corrigir. A frase que é só inglês
 * continua no console.
 */
export function textoDoErroTecnico(erro: unknown, padrao: string): string {
  return traduzir(erro, padrao, (texto) => EM_PORTUGUES.test(texto)).texto;
}

function traduzir(erro: unknown, padrao: string, serve: (texto: string) => boolean) {
  const bruto = mensagemCrua(erro).trim();
  if (!bruto) return { texto: padrao, daPessoa: false };
  registrar(erro, padrao);
  if (semInternet(bruto)) return { texto: SEM_INTERNET, daPessoa: false };
  return serve(bruto) ? { texto: bruto, daPessoa: true } : { texto: padrao, daPessoa: false };
}

export const SEM_INTERNET = "Não foi possível falar com o servidor. Confira a sua conexão e tente de novo.";

/** O supabase-js devolve o erro do banco como objeto comum, com `message`, e não como `Error`. */
function mensagemCrua(erro: unknown): string {
  if (typeof erro === "string") return erro;
  if (typeof erro === "object" && erro !== null) {
    const message = (erro as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

/**
 * Palavras que só o inglês tem: a frase veio da API ou do banco, não do nosso código. Nome de
 * marca e de campo ("API Key", "Client Secret", "OAuth") não entram: aparecem nas frases nossas.
 */
const EM_INGLES =
  /\b(the|is|are|was|were|be|been|not|could|cannot|can't|unable|must|should|does|did|has|have|had|of|to|in|on|at|by|an|and|with|from|this|that|it|please|already|denied|missing|required|expired|exceeded|unknown|duplicate|permission|internal|requests?|response|unexpected|something|wrong|errors?|failed|invalid|unauthorized|forbidden|unavailable|unprocessable|conflict|aborted|timeout|timed)\b/i;
/** Código, HTTP, nome de função, termo de bastidor ou travessão: nunca vai para a tela. */
const TECNICO =
  /https?:|\bhttp\b|\bfunctions?\b|função|\bedge\b|\bjson\b|\bnull\b|\bundefined\b|\bstatus\b|—|violates|constraint|\bcolumn\b|\brelation\b|\bsyntax\b|pgrst|\bjwt\b|\bstack\b|exception|\bsql\b|row-level|\[object|\bvault\b|\bdeploy\b|\bmigrations?\b/i;

/** Tem palavra que só o português tem: a frase é nossa, mesmo com um motivo em inglês dentro. */
const EM_PORTUGUES = /[ãõçáéíóúâêôà]|\b(não|de|para|que|os|da|uma|sem|precisa|respondeu|recusou)\b/i;

function amigavel(texto: string): boolean {
  return texto.length <= 220 && /\p{L}/u.test(texto) && !EM_INGLES.test(texto) && !TECNICO.test(texto);
}

function semInternet(texto: string): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|networkerror|network request failed|load failed/i.test(texto);
}

// O mesmo erro desenhado de novo a cada render vai uma vez só para o console. Texto solto (o
// guardado no estado da tela) não vai: o erro de onde ele saiu já foi registrado.
const registrados = new WeakSet<object>();

function registrar(erro: unknown, padrao: string) {
  if (typeof erro !== "object" || erro === null || registrados.has(erro)) return;
  registrados.add(erro);
  console.error("[erro]", padrao, erro);
}
