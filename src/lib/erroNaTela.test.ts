import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MSG_SESSAO_EXPIRADA } from "@/integrations/supabase/functionError";
import { SEM_INTERNET, textoDoErro, textoDoErroTecnico } from "./erroNaTela";

const PADRAO = "Não foi possível salvar o contato. Tente de novo.";

describe("textoDoErro", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it("mostra a frase que o nosso código já escreve para a pessoa", () => {
    expect(textoDoErro(new Error("Já existe um contato com este telefone."), PADRAO)).toBe(
      "Já existe um contato com este telefone.",
    );
    // sem acento e com nome de campo da marca também é nosso
    expect(textoDoErro(new Error("Informe o nome do funil."), PADRAO)).toBe("Informe o nome do funil.");
    expect(textoDoErro(new Error("O Zernio recusou a API Key."), PADRAO)).toBe("O Zernio recusou a API Key.");
  });

  it("com prefixo, a frase nossa vem depois do que falhou; a crua continua trocada pelo padrão", () => {
    expect(textoDoErro(new Error("sem permissão"), PADRAO, "Não foi possível excluir")).toBe(
      "Não foi possível excluir: sem permissão",
    );
    expect(textoDoErro(new Error("permission denied for table contacts"), PADRAO, "Não foi possível excluir")).toBe(PADRAO);
  });

  it("inglês de API não passa, mesmo com uma palavra que parece português", () => {
    expect(textoDoErro(new Error("new row for relation de_para is not allowed"), PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Could not find the table in the schema cache"), PADRAO)).toBe(PADRAO);
  });

  it("troca a mensagem crua do banco ou da API pelo padrão e manda o detalhe para o console", () => {
    const cru = { message: 'duplicate key value violates unique constraint "contacts_phone_key"', code: "23505" };
    expect(textoDoErro(cru, PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Edge Function returned a non-2xx status code"), PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Unauthorized"), PADRAO)).toBe(PADRAO);
    expect(log).toHaveBeenCalledWith("[erro]", PADRAO, cru);
  });

  it("não mostra português técnico (HTTP, função, bastidor, travessão)", () => {
    expect(textoDoErro(new Error("Falha ao salvar. (HTTP 500)"), PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Falha. O servidor não conseguiu executar a função."), PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Falha. Publique as edge functions e tente de novo."), PADRAO)).toBe(PADRAO);
    expect(textoDoErro(new Error("Não deu — tente depois."), PADRAO)).toBe(PADRAO);
  });

  it("diz o que fazer quando falta internet ou a sessão venceu", () => {
    expect(textoDoErro(new TypeError("Failed to fetch"), PADRAO)).toBe(SEM_INTERNET);
    expect(textoDoErro(new Error(MSG_SESSAO_EXPIRADA), PADRAO)).toBe(MSG_SESSAO_EXPIRADA);
  });

  it("sem erro legível, usa o padrão sem registrar nada", () => {
    expect(textoDoErro(undefined, PADRAO)).toBe(PADRAO);
    expect(textoDoErro(42, PADRAO)).toBe(PADRAO);
    expect(log).not.toHaveBeenCalled();
  });

  it("nas telas de integração, o português técnico passa e o inglês não", () => {
    const daReceita = "A receita não é um JSON válido. Confira vírgulas e aspas; o botão Validar mostra onde está o problema.";
    expect(textoDoErro(new Error(daReceita), PADRAO)).toBe(PADRAO);
    expect(textoDoErroTecnico(new Error(daReceita), PADRAO)).toBe(daReceita);
    const doDestino = "O destino respondeu HTTP 400: missing field name";
    expect(textoDoErroTecnico(new Error(doDestino), PADRAO)).toBe(doDestino);
    expect(textoDoErroTecnico(new Error("Internal Server Error"), PADRAO)).toBe(PADRAO);
    expect(textoDoErroTecnico(new TypeError("Failed to fetch"), PADRAO)).toBe(SEM_INTERNET);
  });

  it("registra o mesmo erro uma vez só, mesmo desenhado de novo", () => {
    const e = new Error("relation does not exist");
    textoDoErro(e, PADRAO);
    textoDoErro(e, PADRAO);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
