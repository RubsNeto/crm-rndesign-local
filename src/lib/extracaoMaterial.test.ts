import { describe, expect, it } from "vitest";
import { csvDoExcel } from "@/test/arquivoDeTeste";
import { extrairMaterial } from "./extracaoMaterial";

describe("extrairMaterial", () => {
  it("a planilha salva pelo Excel do Windows chega à IA com os acentos", async () => {
    const { texto } = await extrairMaterial(csvDoExcel("catalogo.csv", "Serviço;Preço\nAvaliação;R$ 150,00"));
    expect(texto).toBe("Serviço;Preço\nAvaliação;R$ 150,00");
  });
});
