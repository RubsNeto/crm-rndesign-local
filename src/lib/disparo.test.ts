// O trabalho em lote das functions agendadas (_shared/disparo.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { porGrupo } from "../../supabase/functions/_shared/disparo";

afterEach(() => vi.restoreAllMocks());
const pausa = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));

describe("porGrupo", () => {
  it("o grupo travado não segura os outros, e dentro do grupo a ordem fica", async () => {
    const feitos: string[] = [];
    const r = await porGrupo(["a1", "a2", "b1", "b2"], (i) => i[0], async (i) => {
      if (i[0] === "a") await pausa(20);
      feitos.push(i);
    });
    expect(feitos).toEqual(["b1", "b2", "a1", "a2"]);
    expect(r).toEqual({ feitos: 4, sobraram: 0 });
  });

  it("respeita quantos grupos andam ao mesmo tempo", async () => {
    let agora = 0;
    let maior = 0;
    await porGrupo([1, 2, 3, 4, 5, 6], String, async () => {
      maior = Math.max(maior, ++agora);
      await pausa(5);
      agora--;
    }, { aoMesmoTempo: 2 });
    expect(maior).toBe(2);
  });

  it("o erro de um item não impede os outros", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const feitos: number[] = [];
    await porGrupo([1, 2, 3], () => "a", async (i) => {
      if (i === 2) throw new Error("caiu");
      feitos.push(i);
    });
    expect(feitos).toEqual([1, 3]);
    expect(log).toHaveBeenCalledWith("[disparo] item não concluído:", "caiu");
  });

  it("acabou o tempo: nenhum item novo começa, e o que ficou é contado", async () => {
    let relogio = 0;
    const r = await porGrupo([1, 2, 3, 4, 5], () => "a", async () => { relogio += 40; }, { tempoMs: 100, agora: () => relogio });
    expect(r).toEqual({ feitos: 3, sobraram: 2 });
  });

  it("sem itens, não faz nada", async () => {
    expect(await porGrupo([], String, async () => {})).toEqual({ feitos: 0, sobraram: 0 });
  });
});
