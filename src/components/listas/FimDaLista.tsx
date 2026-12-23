import { useEffect, useRef } from "react";
import { Botao } from "@/components/via";

type Props = {
  temMais: boolean;
  carregando: boolean;
  /** A última página falhou: o botão tenta de novo, e a lista não insiste sozinha. */
  falhou?: boolean;
  aoPedir: () => void;
};

/**
 * O fim de uma lista lida em páginas. A página seguinte vem sozinha quando a pessoa chega perto do
 * fim; o botão fica para o teclado e para o navegador que não avisa a rolagem.
 */
export function FimDaLista({ temMais, carregando, falhou = false, aoPedir }: Props) {
  const fim = useRef<HTMLDivElement>(null);
  const pedir = useRef(aoPedir);
  pedir.current = aoPedir;

  useEffect(() => {
    if (!temMais || carregando || falhou || !fim.current || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) pedir.current();
      },
      { rootMargin: "600px" },
    );
    observador.observe(fim.current);
    return () => observador.disconnect();
  }, [temMais, carregando, falhou]);

  if (!temMais) return null;
  return (
    <div ref={fim} className="flex justify-center pt-5" data-testid="fim-da-lista">
      <Botao variante="contorno" tamanho="compacto" onClick={aoPedir} carregando={carregando}>
        {falhou ? "Tentar de novo" : "Mostrar mais"}
      </Botao>
    </div>
  );
}
