/**
 * O Subido troca alguns arquivos do app pelos dele (_interno/subido/). Se a base mudar um desses, a
 * edição do Subido ficaria com o código velho sem ninguém notar: aqui o teste para e diz qual é.
 *
 * Numa cópia do CRM a pasta _interno/ não existe, e não há o que conferir.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const REGISTRO = "_interno/canais.json";
const PASTA = "_interno/subido";
const proprios: Record<string, string | null> = existsSync(REGISTRO) ? JSON.parse(readFileSync(REGISTRO, "utf8")).proprios : {};

/** A versão que o Git daria ao arquivo de hoje. */
function versao(arquivo: string): string | null {
  if (!existsSync(arquivo)) return null;
  const dados = readFileSync(arquivo);
  return createHash("sha1").update(`blob ${dados.length}\0`).update(dados).digest("hex");
}

it.skipIf(!existsSync(REGISTRO))("o Subido acompanha a base em cada arquivo que ele troca", () => {
  const atrasados = Object.keys(proprios).filter((arquivo) => versao(arquivo) !== proprios[arquivo]);
  expect(atrasados, "rode python3 -B _interno/mesclar_subido.py --fazer e confira o resultado").toEqual([]);
});

it.skipIf(!existsSync(REGISTRO))("todo arquivo próprio do Subido está no registro", () => {
  const guardados = readdirSync(PASTA, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`.slice(PASTA.length + 1).replace(/(\.in|\.b64\.txt)$/, ""));
  expect(guardados.sort()).toEqual(Object.keys(proprios).sort());
});
