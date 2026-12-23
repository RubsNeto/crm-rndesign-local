// A leitura da data que vem de fora da tela, uma só: a planilha, o outro CRM, o webhook e a API.
//
// Antes "18/11/2026 14:30" entrava como 11:30, "2026-11-18" como dia 17 e "31/02/2026" como
// 3 de março (VEN-13). Aqui a hora sem fuso é a de Brasília, a data sem hora é o meio-dia de
// Brasília, e a data que não existe não vira outra: quem chama mostra o erro.
import { NAO_ENTENDI } from "./valor.ts";
import { cortar } from "./cortar.ts";

export interface DataLida {
  /** O instante, em ISO. */
  instante: string;
  /** O dia em Brasília ("2026-11-18"), para a coluna que guarda só o dia. */
  dia: string;
}

/** A data lida, `null` quando não há data, ou `NAO_ENTENDI`. */
export type LeituraDaData = DataLida | null | typeof NAO_ENTENDI;

/** Nenhuma data passa disto: texto comprido é outra coisa, e nem chega às expressões abaixo. */
const TAMANHO_MAXIMO = 80;
/** Brasília está três horas atrás de Londres (sem horário de verão desde 2019). */
const ATRASO_DE_BRASILIA = 3 * 60;

const MESES: Record<string, number> = {
  jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7,
  ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12,
};
const MES = `(${Object.keys(MESES).join("|")})[a-z]*\\.?`;
const DIA_DA_SEMANA = /^(?:dom|seg|ter|qua|qui|sex|sab|sun|mon|tue|wed|thu|fri|sat)[a-z-]*\.?,?\s+/;
const DIA_PRIMEIRO = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d+)/;
const ANO_PRIMEIRO = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/;
// "18 de nov. de 2026" e "18-nov-26". O número antes de ":" ou "h" é a hora, não o ano.
const MES_ESCRITO = new RegExp(`^(\\d{1,2})[ºo°]?[\\s/.-]*(?:de\\s+)?${MES}[\\s/.,-]*(?:de\\s+)?(\\d{4}|\\d{2})(?![\\d:h])`);
// "Nov 18, 2026"
const MES_ANTES = new RegExp(`^${MES}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?![\\d:h])`);
const HORA = /^(?:\s+-\s+|[\s,t]*)(?:as\s+)?(\d{1,2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?|h(\d{2})?)(?:\s*(am|pm)\b)?/;
const FUSO = /^\s*(z\b|utc|gmt)?(?:\s*([+-])(\d{1,2}):?(\d{2})?(?!\d))?/;
/** O zero de cada planilha, escrito como data: Excel e Google. */
const ZEROS = new Set(["1900-1-0", "1899-12-30"]);

/** Dia, mês, ano e o que sobra do texto (a hora), ou `null` se não começa por uma data. */
function partes(t: string): { ano: number; mes: number; dia: number; resto: string; anoPrimeiro: boolean } | null {
  // O ano com dois dígitos: "26" é 2026 e "85" é 1985. Com três ou cinco, é erro de digitação.
  const anoDe = (n: string) => (n.length === 2 ? Number(n) + (Number(n) < 70 ? 2000 : 1900) : n.length === 4 ? Number(n) : -1);
  let m = ANO_PRIMEIRO.exec(t);
  if (m) return { ano: Number(m[1]), mes: Number(m[2]), dia: Number(m[3]), resto: t.slice(m[0].length), anoPrimeiro: true };
  if ((m = DIA_PRIMEIRO.exec(t))) return { ano: anoDe(m[3]), mes: Number(m[2]), dia: Number(m[1]), resto: t.slice(m[0].length), anoPrimeiro: false };
  if ((m = MES_ESCRITO.exec(t))) return { ano: anoDe(m[3]), mes: MESES[m[2]], dia: Number(m[1]), resto: t.slice(m[0].length), anoPrimeiro: false };
  if ((m = MES_ANTES.exec(t))) return { ano: Number(m[3]), mes: MESES[m[1]], dia: Number(m[2]), resto: t.slice(m[0].length), anoPrimeiro: false };
  return null;
}

/** Os minutos à frente de Londres que o texto diz, ou `null` quando ele não diz o fuso. */
function fusoEscrito(resto: string, anoPrimeiro: boolean): number | null {
  const [, nome, sinal, horas, minutos] = FUSO.exec(resto) ?? [];
  // "18/11/2026 09:00-10:00" é um intervalo: número solto só é fuso no formato dos sistemas.
  if (sinal && (nome || anoPrimeiro) && Number(horas) <= 14) {
    return (sinal === "-" ? -1 : 1) * (Number(horas) * 60 + Number(minutos ?? 0));
  }
  return nome ? 0 : null;
}

export function lerData(bruto: unknown): LeituraDaData {
  if (bruto === null || bruto === undefined) return null;
  if (typeof bruto !== "string") return NAO_ENTENDI;
  const t = bruto.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(DIA_DA_SEMANA, "");
  if (t === "") return null;
  if (t.length > TAMANHO_MAXIMO) return NAO_ENTENDI;

  const p = partes(t);
  if (!p) return NAO_ENTENDI;
  const { ano, mes, dia } = p;
  if ((mes === 0 && dia === 0) || ZEROS.has(`${ano}-${mes}-${dia}`)) return null;
  if (ano < 1900 || ano > 2100) return NAO_ENTENDI;
  // O calendário confere: 31/02 viraria 3 de março, e o mês 18 pularia para o outro ano.
  const noCalendario = new Date(Date.UTC(ano, mes - 1, dia));
  if (noCalendario.getUTCMonth() !== mes - 1 || noCalendario.getUTCDate() !== dia) return NAO_ENTENDI;
  const escrito = noCalendario.toISOString().slice(0, 10);

  const h = HORA.exec(p.resto);
  // Meio-dia: o dia é o mesmo em qualquer fuso em que alguém abra a tela.
  if (!h) return { instante: `${escrito}T15:00:00.000Z`, dia: escrito };
  let hora = Number(h[1]);
  if (h[6] === "pm" && hora < 12) hora += 12;
  if (h[6] === "am" && hora === 12) hora = 0;
  const minuto = Number(h[2] ?? h[5] ?? 0), segundo = Number(h[3] ?? 0);
  if (hora > 23 || minuto > 59 || segundo > 59) return NAO_ENTENDI;

  const fuso = fusoEscrito(p.resto.slice(h[0].length), p.anoPrimeiro);
  const instante = Date.UTC(ano, mes - 1, dia, hora, minuto - (fuso ?? -ATRASO_DE_BRASILIA), segundo, Number((h[4] ?? "").padEnd(3, "0")));
  // Meia-noite em ponto de Londres é a data sem hora que passou por outro sistema (n8n, Make): o dia é o escrito.
  const dataSemHora = fuso === 0 && hora === 0 && minuto === 0 && segundo === 0;
  return {
    instante: new Date(instante).toISOString(),
    dia: dataSemHora ? escrito : new Date(instante - ATRASO_DE_BRASILIA * 60_000).toISOString().slice(0, 10),
  };
}

/**
 * O prazo de uma tarefa, em dias a partir de hoje, ao meio-dia de Brasília: longe das bordas do
 * dia, como a tela grava. Sem um número de dias, sem prazo.
 */
export function prazoEmDias(dias: unknown, agora = Date.now()): string | null {
  const n = typeof dias === "string" && dias.trim() !== "" ? Number(dias) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > 365) return null;
  const hoje = new Date(agora - ATRASO_DE_BRASILIA * 60_000).toISOString().slice(0, 10);
  return new Date(Date.parse(`${hoje}T12:00:00-03:00`) + n * 86_400_000).toISOString();
}

/** A data que veio de fora, ou o erro de quem chama. O que não dá para entender nunca vira outra data. */
export function dataOuErro(bruto: unknown, recusar: (frase: string) => Error): DataLida | null {
  const lida = lerData(bruto);
  if (lida !== NAO_ENTENDI) return lida;
  const texto = typeof bruto === "string" ? bruto.trim() : JSON.stringify(bruto) ?? String(bruto);
  const curto = texto.length > 40 ? `${cortar(texto, 40)}…` : texto;
  throw recusar(`Não entendi a data "${curto}". Confira se ela existe e escreva como 18/11/2026.`);
}
