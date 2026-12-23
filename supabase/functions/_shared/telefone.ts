// O mesmo telefone aparece de vários jeitos: "(11) 98765-4321" no formulário,
// "5511987654321" no WhatsApp e "551187654321" na conta de WhatsApp criada antes
// do nono dígito. As regras daqui são as de `telefone_chave`, no banco.

/** Sem máscara, sem o 55 e sem o nono dígito do celular. null se não for um telefone. */
export function chaveDoTelefone(telefone: string | null | undefined): string | null {
  const n = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "")
    .replace(/^550?([1-9]{2}\d{8,9})$/, "$1")
    .replace(/^([1-9]{2})9([6-9]\d{7})$/, "$1$2");
  return n.length >= 8 ? n : null;
}

/** Dois telefones são da mesma pessoa, mesmo escritos de jeitos diferentes? */
export function telefonesIguais(a: string | null | undefined, b: string | null | undefined): boolean {
  const chave = chaveDoTelefone(a);
  return chave !== null && chave === chaveDoTelefone(b);
}

/**
 * Os jeitos em que o número pode estar gravado numa conversa: com e sem o nono
 * dígito, com e sem o 55 (histórico importado). O que veio é o primeiro. Só vale
 * para número do Brasil com o 55; os outros têm um jeito só.
 */
export function variantesDoTelefone(telefone: string): string[] {
  const nacional = telefone.match(/^55([1-9]{2})(\d{8,9})$/);
  if (!nacional) return [telefone];
  const [, ddd, numero] = nacional;
  const celular = numero.match(/^9?([6-9]\d{7})$/)?.[1];
  const numeros = celular ? [`9${celular}`, celular] : [numero];
  return [...new Set([telefone, ...numeros.map((n) => `55${ddd}${n}`), ...numeros.map((n) => ddd + n)])];
}

/** O telefone do cadastro no formato do WhatsApp: só números, com o 55 quando veio sem o país. */
export function telefoneParaEnvio(telefone: string | null | undefined): string | null {
  const n = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (n.length < 10) return null;
  return n.length <= 11 ? `55${n}` : n;
}

/** O telefone que veio de fora, como o CRM guarda. Sem o DDD, fica só com os números, para a equipe completar. */
export function telefoneParaGravar(bruto: unknown): string | null {
  const n = String(bruto ?? "").replace(/\D/g, "");
  return telefoneParaEnvio(n) ?? (n.length >= 8 ? n : null);
}

/**
 * Como a equipe lê: "5511987654321" vira "(11) 98765-4321". O de fora do Brasil fica com o
 * país. Com ramal ou dois números no mesmo campo, fica como foi escrito.
 */
export function telefoneNaTela(telefone: string): string {
  const n = telefone.replace(/\D/g, "");
  if (/[a-z]/i.test(telefone) || n.length > 15) return telefone;
  const nacional = n.match(/^(?:55)?([1-9]{2})(9\d{4}|\d{4})(\d{4})$/);
  if (nacional) return `(${nacional[1]}) ${nacional[2]}-${nacional[3]}`;
  return n.length >= 8 ? `+${n}` : telefone;
}

/**
 * Quem usa nome de usuário no WhatsApp pode não mostrar o telefone. No lugar dele
 * a Meta manda um identificador, com o país na frente: "BR.13491208655302741918".
 */
export const semTelefone = (destino: string): boolean => /^[A-Z]{2}\.[0-9A-Za-z]+$/.test(destino);

/** Os canais em que a conversa é com um telefone. Nos outros, o que identifica a pessoa é um código do canal. */
const CANAIS_COM_TELEFONE = ["whatsapp", "sms", "rcs", "imessage"];

/** O telefone de quem conversa, como a equipe lê. null: o canal não tem telefone, ou a pessoa não mostra o dela. */
export function telefoneNoCanal(canal: string, destino: string | null | undefined): string | null {
  if (!destino || !CANAIS_COM_TELEFONE.includes(canal) || semTelefone(destino)) return null;
  return telefoneNaTela(destino);
}

/** Para quem vai a mensagem, no formato da Meta: o telefone num campo, o identificador em outro. */
export const paraQuem = (destino: string): { to: string } | { recipient: string } =>
  semTelefone(destino) ? { recipient: destino } : { to: destino };
