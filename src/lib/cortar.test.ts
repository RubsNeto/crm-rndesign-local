// O corte de texto que não parte um emoji ao meio (_shared/cortar.ts) e quem depende dele.
import { describe, expect, it } from "vitest";
import { cortar, textoValido } from "./cortar";
import { mensagemComArquivo, mensagemDeTexto } from "../../supabase/functions/_shared/mensagemDaConversa";

/** O banco lê o texto como JSON: a metade de um emoji faz ele recusar o pedido inteiro. */
const oBancoAceita = (texto: string) => !/[\0\uD800-\uDFFF]/u.test(texto);

describe("cortar", () => {
  it("o emoji que não cabe inteiro sai inteiro", () => {
    expect(cortar("abc😀", 4)).toBe("abc");
    expect(cortar("abc😀", 5)).toBe("abc😀");
    expect(cortar("abc", 10)).toBe("abc");
  });
  it("tira o que o banco recusa, e só isso", () => {
    expect(textoValido("Olá, João! 👩‍👧 R$ 1.500,00")).toBe("Olá, João! 👩‍👧 R$ 1.500,00");
    expect(textoValido("a\uD83Db\uDE00c\0d")).toBe("abcd");
  });
});

describe("a mensagem do cliente", () => {
  const noLimite = `${"a".repeat(119)}😀 e o resto`;
  it("texto longo com um emoji bem no corte da prévia entra inteiro", () => {
    const lida = mensagemDeTexto(noLimite)!;
    expect(lida.texto).toBe(noLimite);
    expect(lida.previa).toBe("a".repeat(119));
  });
  it("a legenda também", () => {
    const { texto, previa } = mensagemComArquivo("image", { legenda: noLimite });
    expect(texto).toBe(noLimite);
    expect(oBancoAceita(previa)).toBe(true);
  });
  it("a metade solta que o provedor mandar não derruba a gravação", () => {
    expect(mensagemDeTexto("Oi\uD83D")).toMatchObject({ texto: "Oi", previa: "Oi" });
    expect(mensagemDeTexto("\uD83D")).toBeNull();
  });
});
