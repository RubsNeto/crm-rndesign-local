// Os guias dizem de quem é a tela (a Ajuda e o assistente leem a marca `admin`): ela tem de
// bater com o que a pessoa abre de verdade, senão o guia promete a tela a quem vê "Acesso
// restrito", ou esconde a que é de todos.
import { describe, expect, it } from "vitest";
import { podeAbrirCaminho } from "@/lib/acesso";
import { GUIAS } from "./guias";
import { PROBLEMAS } from "./problemas";

describe("de quem é a tela de cada guia", () => {
  it("a marca de administrador é a da tela para onde o guia leva", () => {
    expect(GUIAS.filter((g) => !!g.admin !== !podeAbrirCaminho(g.onde.to, false)).map((g) => g.id)).toEqual([]);
  });

  it("o que a pessoa faz sozinha não leva a uma tela de administrador", () => {
    const destino = (id: string) => GUIAS.find((g) => g.id === id)!.onde.to;
    // Rever o que a IA entendeu de um contato é na ficha dele; a tela de Análises é das regras.
    expect(destino("memoria")).toBe("/contacts");
    expect(podeAbrirCaminho(destino("notificacoes"), false)).toBe(true);
    expect(podeAbrirCaminho(destino("agenda"), false)).toBe(true);
  });

  it("o problema da tela que não aparece diz o que a equipe abre em Configurações", () => {
    const p = PROBLEMAS.find((x) => x.id === "nao-vejo-aba")!;
    for (const nome of ["Seu perfil", "Notificações", "Agenda"]) expect(p.causas.join(" ")).toContain(nome);
  });
});
