import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadCsv, parseCsv, textoDoArquivo, toCsv } from "@/lib/csv";
import { csvDoExcel } from "@/test/arquivoDeTeste";

const BOM = String.fromCharCode(0xfeff);

describe("parseCsv", () => {
  it("lê um CSV simples separado por vírgula", () => {
    const { headers, rows } = parseCsv("Nome,Email\nMaria,maria@x.com\nJoão,joao@x.com");
    expect(headers).toEqual(["Nome", "Email"]);
    expect(rows).toEqual([
      ["Maria", "maria@x.com"],
      ["João", "joao@x.com"],
    ]);
  });

  it("detecta ponto e vírgula (padrão do Excel brasileiro)", () => {
    const { headers, rows } = parseCsv("Nome;Cidade\nMaria;São Paulo");
    expect(headers).toEqual(["Nome", "Cidade"]);
    expect(rows).toEqual([["Maria", "São Paulo"]]);
  });

  it("respeita vírgula e quebra de linha dentro de aspas", () => {
    const { rows } = parseCsv('Nome,Obs\n"Souza, Maria","linha 1\nlinha 2"');
    expect(rows).toEqual([["Souza, Maria", "linha 1\nlinha 2"]]);
  });

  it("entende aspas escapadas com aspas duplas", () => {
    const { rows } = parseCsv('Nome,Apelido\nMaria,"a ""chefa"""');
    expect(rows).toEqual([["Maria", 'a "chefa"']]);
  });

  it("remove o BOM do Excel e normaliza CRLF", () => {
    const { headers, rows } = parseCsv(`${BOM}Nome,Email\r\nMaria,maria@x.com\r\n`);
    expect(headers).toEqual(["Nome", "Email"]);
    expect(rows).toEqual([["Maria", "maria@x.com"]]);
  });

  it("descarta linhas em branco", () => {
    const { rows } = parseCsv("Nome\nMaria\n\n\nJoão\n");
    expect(rows).toEqual([["Maria"], ["João"]]);
  });

  it("mantém o número da linha física mesmo com linhas em branco no meio", () => {
    // João está na linha 5 do arquivo; sem isso, o erro apontaria a linha 3.
    const { rows, lineNumbers } = parseCsv("Nome\nMaria\n\nJoão\n");
    expect(rows).toEqual([["Maria"], ["João"]]);
    expect(lineNumbers).toEqual([2, 4]);
  });

  it("conta as quebras de linha dentro de aspas ao numerar", () => {
    const { lineNumbers } = parseCsv('Nome,Obs\nMaria,"linha 1\nlinha 2"\nJoão,ok');
    // O registro de João começa na linha 4 do arquivo, não na 3.
    expect(lineNumbers).toEqual([2, 4]);
  });

  it("devolve vazio para arquivo sem conteúdo", () => {
    expect(parseCsv("")).toEqual({ headers: [], rows: [], lineNumbers: [] });
  });
});

describe("textoDoArquivo", () => {
  it("lê o CSV do Excel do Windows (Windows-1252) com os acentos", async () => {
    await expect(textoDoArquivo(csvDoExcel("a.csv", "Endereço;Observação\nSão João;à vista"))).resolves
      .toBe("Endereço;Observação\nSão João;à vista");
  });

  it("lê UTF-8 com e sem BOM, como o Google Sheets e o próprio CRM escrevem", async () => {
    await expect(textoDoArquivo(new File(["Endereço;R$ 10 €"], "a.csv"))).resolves.toBe("Endereço;R$ 10 €");
    const { headers } = parseCsv(await textoDoArquivo(new File([`${BOM}Nome;Cidade\nJoão;Poá`], "a.csv")));
    expect(headers).toEqual(["Nome", "Cidade"]);
  });

  it("o euro e as aspas curvas, que só o Windows-1252 tem nesses códigos", async () => {
    const bytes = new Uint8Array([0x80, 0x20, 0x93, 0xe3, 0x94]);
    await expect(textoDoArquivo(new File([bytes], "a.csv"))).resolves.toBe("€ “ã”");
  });
});

describe("downloadCsv", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("põe o BOM no arquivo que chega sem ele (o relatório de erros), e não repete", async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal("URL", { createObjectURL: (b: Blob) => { blobs.push(b); return "blob:x"; }, revokeObjectURL: vi.fn() });
    const clicar = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadCsv("erros.csv", "linha;erro\n3;título vazio");
    downloadCsv("contatos.csv", toCsv(["Nome"], [["João"]]));
    expect(clicar).toHaveBeenCalledTimes(2);
    // 3 bytes de BOM; o "í" e o "ã" ocupam dois.
    expect(blobs.map((b) => b.size)).toEqual([3 + "linha;erro\n3;título vazio".length + 1, 3 + "Nome\nJoão".length + 1]);
    clicar.mockRestore();
  });
});

describe("toCsv", () => {
  it("separa por ponto e vírgula, que o Excel em português abre em colunas, e escapa o que precisa", () => {
    const csv = toCsv(["Nome", "Obs"], [["Souza, Maria", 'diz "oi"'], ["João; Lia", "linha 1\nlinha 2"]]);
    const withoutBom = csv.slice(1);
    expect(withoutBom).toBe('Nome;Obs\n"Souza, Maria";"diz ""oi"""\n"João; Lia";"linha 1\nlinha 2"');
  });

  it.each(["=HYPERLINK(\"http://x\")", "+SOMA(1)", "-2+3", "@SUM(1+1)", "\t=1+1", "\r=1+1", "@joana"])(
    "o texto que a planilha leria como fórmula leva um apóstrofo: %j", (nome) => {
      const [, linha] = [toCsv(["Nome"], [[nome]]).slice(1, 6), toCsv(["Nome"], [[nome]]).slice(6)];
      expect(linha.replace(/^"/, "").startsWith(`'${nome[0]}`)).toBe(true);
    });

  it.each(["-10,50", "-3", "+5511987654321", "+55 (11) 98765-4321", "-", "1.500,00", "-12,5%", "a=b", "Ana - filial"])(
    "número, telefone e texto comum vão como estão: %s", (valor) => {
      expect(parseCsv(toCsv(["A"], [[valor]])).rows).toEqual([[valor]]);
      expect(toCsv(["A"], [[valor]])).not.toContain("'");
    });

  it("o arquivo exportado volta igual: o apóstrofo sai na importação", () => {
    const linhas = [["=1+1", "@joana", "d'Ávila", "'aspas'"]];
    expect(parseCsv(toCsv(["A", "B", "C", "D"], linhas)).rows).toEqual(linhas);
  });

  it("escreve o BOM para o Excel abrir acentuação corretamente", () => {
    expect(toCsv(["Nome"], [["João"]]).startsWith(BOM)).toBe(true);
  });

  it("trata null e undefined como célula vazia", () => {
    expect(toCsv(["A", "B"], [[null, undefined]]).slice(1)).toBe("A;B\n;");
  });

  it("faz round-trip: o que exporta, importa de volta igual", () => {
    const rows = [["Souza, Maria", 'diz "oi"', "linha 1\nlinha 2"]];
    const parsed = parseCsv(toCsv(["A", "B", "C"], rows));
    expect(parsed.rows).toEqual(rows);
  });

  it("com a vírgula pedida, o leitor acha o separador sozinho", () => {
    const rows = [["Souza; Maria", "a, b", "x"]];
    const parsed = parseCsv(toCsv(["A", "B", "C"], rows, ","));
    expect(parsed.headers).toEqual(["A", "B", "C"]);
    expect(parsed.rows).toEqual(rows);
  });
});
