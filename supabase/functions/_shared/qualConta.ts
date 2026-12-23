// Qual número sai quando ninguém escolheu. O servidor e as telas usam a mesma regra: os modelos
// que a tela oferece são os do número que vai mandar. Quem chama passa só as contas ligadas de
// WhatsApp, da mais nova para a mais antiga.

interface Conta { provider: string; role: string }

/** A Evolution vem antes porque aceita texto livre; a Meta e o Zernio pedem um modelo aprovado. */
const ORDEM = ["evolution", "meta_official", "zernio"];

/** A que começa conversa: abordagem ativa e automações. */
export function contaQueComeca<C extends Conta>(contas: readonly C[]): C | null {
  const podem = contas.filter((c) => c.role !== "passivo");
  for (const provider of ORDEM) {
    const conta = podem.find((c) => c.provider === provider);
    if (conta) return conta;
  }
  return null;
}

/**
 * A dos avisos à equipe e dos lembretes ao contato: a marcada em Canais; sem marcação, a que
 * começa conversa. A que só responde não sai daqui sem a marcação, porque lembrete é mensagem
 * que a empresa começa.
 */
export const contaDosAvisos = <C extends Conta & { notifications_default: boolean }>(contas: readonly C[]): C | null =>
  contas.find((c) => c.notifications_default) ?? contaQueComeca(contas);
