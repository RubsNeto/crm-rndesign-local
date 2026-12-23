// Só para os testes: o jsdom não tem `matchMedia` de verdade nem Web Animations, que o palco das
// telas de conta lê para saber se anda e em que tela está.

const matchMediaOriginal = window.matchMedia;
const animateOriginal = Element.prototype.animate;

/** Responde às perguntas da janela com `responder`; ninguém é avisado de mudança. */
export function simularJanela(responder: (consulta: string) => boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: responder(query),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

export function simularMovimentoReduzido(reduzido: boolean) {
  simularJanela((consulta) => reduzido && consulta.includes("prefers-reduced-motion: reduce"));
}

/** Uma WAAPI falsa: cada animação termina no próximo tique (o jsdom não tem `animate`). */
export function instalarWaapi() {
  Element.prototype.animate = function animate() {
    const ouvintes: Record<string, Array<() => void>> = { finish: [], cancel: [] };
    let feita = false;
    const animacao = {
      addEventListener: (tipo: string, fn: () => void) => ouvintes[tipo]?.push(fn),
      cancel: () => {
        if (feita) return;
        feita = true;
        ouvintes.cancel.forEach((fn) => fn());
      },
    };
    setTimeout(() => {
      if (feita) return;
      feita = true;
      ouvintes.finish.forEach((fn) => fn());
    }, 0);
    return animacao as unknown as Animation;
  };
}

/** Devolve a janela e as animações como o teste achou. */
export function devolverJanela() {
  Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: matchMediaOriginal });
  if (animateOriginal) Element.prototype.animate = animateOriginal;
  else delete (Element.prototype as { animate?: unknown }).animate;
}
