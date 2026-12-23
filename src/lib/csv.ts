/**
 * CSV mínimo, sem dependências.
 *
 * Lida com o que aparece em arquivo exportado de Excel/Google Sheets no Brasil:
 * separador `,` ou `;` (detectado), campos entre aspas com vírgula e quebra de
 * linha dentro, aspas escapadas com `""`, BOM do Excel e CRLF.
 */

/** BOM do Excel. Declarado por codigo: o caractere literal e invisivel e o lint o rejeita. */
const BOM = String.fromCharCode(0xfeff);

/** O que a planilha executa como fórmula quando está no começo da célula. */
const COMECA_FORMULA = /^[=+\-@\t\r]/;
/** Número e telefone ("-10,50", "+55 (11) 98765-4321") também começam com sinal, e não são fórmula. */
const SO_NUMERO = /^[+-]?[\d\s().,-]+%?$/;
/** A célula que `toCsv` escreveu com o apóstrofo na frente. */
const COM_APOSTROFO = /^'[=+\-@\t\r]/;

/**
 * O texto do arquivo que a pessoa escolheu. O Excel do Windows salva "CSV (separado por vírgulas)"
 * em Windows-1252, e lido como UTF-8 "João" chega sem o "ã": o que não é UTF-8 é lido como ele.
 */
export async function textoDoArquivo(arquivo: Blob): Promise<string> {
  const bytes = await new Promise<ArrayBuffer>((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(leitor.result as ArrayBuffer);
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsArrayBuffer(arquivo);
  });
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Detecta o separador pela primeira linha fora de aspas: vence o que aparecer mais. */
function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.indexOf("\n") === -1 ? text.length : text.indexOf("\n"));
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (const char of firstLine) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && char === ",") commas++;
    else if (!inQuotes && char === ";") semicolons++;
  }
  return semicolons > commas ? ";" : ",";
}

/** O texto da célula, sem o apóstrofo que `toCsv` põe: o arquivo exportado volta igual. */
function celula(campo: string): string {
  const texto = campo.trim();
  return COM_APOSTROFO.test(texto) ? texto.slice(1) : texto;
}

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  /**
   * Linha física de cada item de `rows` no arquivo original (1-based, contando o
   * cabeçalho e as linhas em branco descartadas).
   *
   * Sem isto, uma linha vazia no meio do arquivo desloca a numeração e o erro
   * mostrado ao usuário aponta para a linha errada na hora de corrigir a planilha.
   */
  lineNumbers: number[];
}

export function parseCsv(input: string): ParsedCsv {
  const withoutBom = input.startsWith(BOM) ? input.slice(1) : input;
  const text = withoutBom.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const delimiter = detectDelimiter(text);

  const rows: string[][] = [];
  // Linha física onde cada registro começa — um campo entre aspas pode conter
  // quebras de linha, então isso não é simplesmente o índice do array.
  const startLines: number[] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") line++;
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(celula(field));
      field = "";
    } else if (char === "\n") {
      row.push(celula(field));
      rows.push(row);
      startLines.push(rowStartLine);
      row = [];
      field = "";
      line++;
      rowStartLine = line;
    } else {
      field += char;
    }
  }

  // Último campo/linha, quando o arquivo não termina em quebra de linha.
  if (field !== "" || row.length > 0) {
    row.push(celula(field));
    rows.push(row);
    startLines.push(rowStartLine);
  }

  // Descarta linhas totalmente vazias (rodapé em branco é comum), preservando
  // o número da linha física de cada registro que sobrou.
  const kept = rows
    .map((cells, index) => ({ cells, line: startLines[index] }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));

  if (kept.length === 0) return { headers: [], rows: [], lineNumbers: [] };

  const [header, ...body] = kept;
  return {
    headers: header.cells,
    rows: body.map((entry) => entry.cells),
    lineNumbers: body.map((entry) => entry.line),
  };
}

function escapeCell(value: unknown): string {
  const texto = value === null || value === undefined ? "" : String(value);
  // O nome que chega de fora ("=HYPERLINK(...)") não pode virar fórmula na planilha de quem exporta.
  const str = COMECA_FORMULA.test(texto) && !SO_NUMERO.test(texto) ? `'${texto}` : texto;
  return /["\n\r;,]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/**
 * Gera CSV com BOM, para o Excel abrir acentuação corretamente. O separador é o `;`: com ele o
 * Excel em português já abre cada coluna na sua célula (com `,`, tudo cai na primeira).
 */
export function toCsv(headers: string[], rows: unknown[][], separador: "," | ";" = ";"): string {
  const lines = [headers.map(escapeCell).join(separador), ...rows.map((r) => r.map(escapeCell).join(separador))];
  return BOM + lines.join("\n");
}

export function downloadCsv(filename: string, content: string) {
  // O relatório de erros da importação chega pronto, sem o BOM.
  const blob = new Blob([content.startsWith(BOM) ? content : BOM + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
