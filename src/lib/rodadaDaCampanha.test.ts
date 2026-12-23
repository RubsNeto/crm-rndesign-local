// O ritmo de uma rodada de campanha (campaign-dispatcher/rodada.ts), sem banco e sem provedor.
import { describe, expect, it } from "vitest";
import { type Portas, type Resultado, rodar } from "../../supabase/functions/campaign-dispatcher/rodada";

const OK: Resultado = { ok: true };
const SEM_WHATSAPP: Resultado = { ok: false, motivo: "Este número não tem WhatsApp.", daPessoa: true };
const VENCEU: Resultado = { ok: false, motivo: "O acesso da Meta venceu." };

/** Uma fila de mentira: quem é reservado sai dela, e quem é devolvido volta. */
function fila(quantos: number, responder: (numero: number, vez: number) => Resultado | Promise<Resultado>, porLote = 4) {
  const naFila = Array.from({ length: quantos }, (_, i) => i + 1);
  const mandados: number[] = [];
  const portas: Portas<number> = {
    reservar: async () => naFila.splice(0, porLote),
    enviar: async (n) => { mandados.push(n); return responder(n, mandados.length); },
    devolver: async (d) => { naFila.push(...d); },
    continua: async () => true,
  };
  return { portas, naFila, mandados };
}
const umPorVez = { tempoMs: 1000, aoMesmoTempo: 1 };

describe("a rodada da campanha", () => {
  it("vai até o fim da lista, lote por lote", async () => {
    const f = fila(10, () => OK);
    expect(await rodar(f.portas, { tempoMs: 1000 })).toEqual({ enviadas: 10, falharam: 0, esperar: false, pausa: null });
    expect(new Set(f.mandados).size).toBe(10);
    expect(f.naFila).toEqual([]);
  });

  it("falha de uma pessoa não para a campanha, nem muitas seguidas", async () => {
    const f = fila(12, (n) => (n <= 8 ? SEM_WHATSAPP : OK));
    expect(await rodar(f.portas, umPorVez)).toEqual({ enviadas: 4, falharam: 8, esperar: false, pausa: null });
  });

  it("cinco falhas seguidas do número: pausa com o motivo, e todas voltam para a fila", async () => {
    const f = fila(12, (n) => (n <= 3 ? OK : VENCEU));
    expect(await rodar(f.portas, umPorVez)).toEqual({ enviadas: 3, falharam: 0, esperar: false, pausa: VENCEU.motivo });
    expect(f.mandados).toHaveLength(8);
    expect([...f.naFila].sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("com vários envios ao mesmo tempo, os que já estavam a caminho também voltam", async () => {
    const f = fila(12, () => VENCEU);
    const fim = await rodar(f.portas, { tempoMs: 1000, aoMesmoTempo: 4 });
    expect(fim).toEqual({ enviadas: 0, falharam: 0, esperar: false, pausa: VENCEU.motivo });
    expect(f.naFila).toHaveLength(12);
  });

  it("um envio que deu certo no meio recomeça a contagem", async () => {
    const f = fila(9, (n) => (n === 5 ? OK : VENCEU));
    expect(await rodar(f.portas, umPorVez)).toMatchObject({ enviadas: 1, falharam: 8, pausa: null });
  });

  it("a lista acabou e nenhuma saiu: o problema é do número, mesmo com menos de cinco", async () => {
    const f = fila(2, () => VENCEU);
    expect(await rodar(f.portas, umPorVez)).toEqual({ enviadas: 0, falharam: 0, esperar: false, pausa: VENCEU.motivo });
    expect(f.naFila).toEqual([1, 2]);
  });

  it("envio que pode ter chegado nunca volta para a fila", async () => {
    const f = fila(5, () => ({ ...VENCEU, incerto: true }));
    expect(await rodar(f.portas, umPorVez)).toMatchObject({ falharam: 5, pausa: VENCEU.motivo });
    expect(f.naFila).toEqual([]);
  });

  it("o provedor pediu calma: a pessoa e o resto do lote esperam a próxima rodada", async () => {
    const f = fila(8, (n) => (n === 3 ? { ok: false, motivo: "Muitos envios.", espere: true } : OK));
    expect(await rodar(f.portas, umPorVez)).toEqual({ enviadas: 2, falharam: 0, esperar: true, pausa: null });
    expect(f.naFila).toEqual([5, 6, 7, 8, 4, 3]);
  });

  it("calma pedida junto com um envio que deu certo: esse conta como enviado", async () => {
    const f = fila(4, (n) => (n === 2 ? { ok: true, espere: true } : OK));
    expect(await rodar(f.portas, umPorVez)).toMatchObject({ enviadas: 2, esperar: true });
    expect(f.naFila).toEqual([3, 4]);
  });

  it("alguém pausou ou cancelou: para depois do lote", async () => {
    const f = fila(12, () => OK);
    f.portas.continua = async (_enviados, enviadas) => enviadas < 8;
    expect(await rodar(f.portas, umPorVez)).toMatchObject({ enviadas: 8, pausa: null });
    expect(f.naFila).toEqual([9, 10, 11, 12]);
  });

  it("acabou o tempo no meio do lote: o resto volta para a fila", async () => {
    let relogio = 0;
    const f = fila(8, () => { relogio += 40; return OK; });
    expect(await rodar(f.portas, { tempoMs: 100, aoMesmoTempo: 1, agora: () => relogio })).toMatchObject({ enviadas: 3 });
    expect(f.naFila).toEqual([5, 6, 7, 8, 4]);
  });

  it("depois de cada lote, conta quem recebeu e o total", async () => {
    const f = fila(6, (n) => (n === 2 ? SEM_WHATSAPP : OK));
    const lotes: [number[], number][] = [];
    f.portas.continua = async (enviados, total) => { lotes.push([enviados, total]); return true; };
    await rodar(f.portas, umPorVez);
    expect(lotes).toEqual([[[1, 3, 4], 3], [[5, 6], 5]]);
  });
});
