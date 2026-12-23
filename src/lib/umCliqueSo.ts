import type { MouseEvent } from "react";

/**
 * Um clique duplo vale um clique só. O botão trava quando a gravação começa, mas só depois que a
 * tela é desenhada de novo: o segundo clique chegava antes, e nasciam dois contatos iguais ou a
 * mensagem saía duas vezes. `detail` é a contagem de cliques seguidos no mesmo lugar, do navegador.
 */
export function umCliqueSo<E extends HTMLElement>(aoClicar?: (e: MouseEvent<E>) => void) {
  return (e: MouseEvent<E>) => {
    if (e.detail > 1) {
      e.preventDefault();
      return;
    }
    aoClicar?.(e);
  };
}
