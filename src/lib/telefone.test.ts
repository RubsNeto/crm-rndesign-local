// O mesmo telefone escrito de vários jeitos (_shared/telefone.ts). As regras são as de
// telefone_chave, no banco, provadas em contatos.sql.
import { describe, expect, it } from "vitest";
import {
  chaveDoTelefone, paraQuem, semTelefone, telefoneParaEnvio, telefonesIguais, variantesDoTelefone,
} from "../../supabase/functions/_shared/telefone";

describe("telefonesIguais", () => {
  it.each(["(11) 98765-4321", "11987654321", "5511987654321", "551187654321", "+55 (11) 8765-4321", "011987654321", "55011987654321"])(
    "%s é o mesmo número", (t) => expect(telefonesIguais(t, "5511987654321")).toBe(true));
  it.each(["11987654322", "21987654321", "987654321", "", null, "sem número"])("%s não é", (t) => {
    expect(telefonesIguais(t, "5511987654321")).toBe(false);
  });
  it("fixo não ganha nono dígito", () => {
    expect(chaveDoTelefone("(11) 3333-4444")).toBe("1133334444");
    expect(telefonesIguais("1133334444", "11933334444")).toBe(false);
  });
  it("número curto demais não identifica ninguém", () => {
    expect(chaveDoTelefone("123")).toBeNull();
    expect(telefonesIguais("123", "123")).toBe(false);
  });
});

it("os jeitos em que pode estar gravado: o que veio é o primeiro", () => {
  expect(variantesDoTelefone("551187654321")).toEqual(["551187654321", "5511987654321", "11987654321", "1187654321"]);
  expect(variantesDoTelefone("551133334444")).toEqual(["551133334444", "1133334444"]);
  expect(variantesDoTelefone("14155550123")).toEqual(["14155550123"]);
});

it("para enviar: só números, com o 55 quando veio sem o país", () => {
  expect(telefoneParaEnvio("(11) 98765-4321")).toBe("5511987654321");
  expect(telefoneParaEnvio("1133334444")).toBe("551133334444");
  expect(telefoneParaEnvio("+1 415 555 01234")).toBe("141555501234");
  expect(telefoneParaEnvio("98765-4321")).toBeNull();
});

it("quem não mostra o telefone recebe pelo identificador", () => {
  expect(semTelefone("BR.13491208655302741918")).toBe(true);
  expect(semTelefone("5511987654321")).toBe(false);
  expect(paraQuem("BR.1349")).toEqual({ recipient: "BR.1349" });
  expect(paraQuem("5511987654321")).toEqual({ to: "5511987654321" });
});
