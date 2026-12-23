import { useRef, type KeyboardEvent } from "react";
import type { Classes } from "./cx";
import estilos from "./Opcoes.module.css";

const s = estilos as Classes<"opcoes" | "opcao" | "marca" | "titulo" | "dica">;

export interface OpcaoComDica<T extends string> {
  valor: T;
  rotulo: string;
  dica: string;
}

/**
 * Escolha única com as opções à vista, cada uma com a explicação embaixo (para escolha
 * curta, sem explicação, use o `Segmentado`). É um grupo de rádio: as setas andam entre
 * as opções. `rotuladoPor` é o id do texto que dá nome ao grupo.
 */
export function Opcoes<T extends string>({
  rotuladoPor,
  valor,
  aoMudar,
  opcoes,
  testId,
}: {
  rotuladoPor: string;
  /** null: nada marcado ainda (a pessoa precisa escolher). */
  valor: T | null;
  aoMudar: (valor: T) => void;
  opcoes: readonly OpcaoComDica<T>[];
  /** Vai em cada opção. */
  testId?: string;
}) {
  const botoes = useRef(new Map<T, HTMLButtonElement>());

  const andar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const i = opcoes.findIndex((o) => o.valor === valor);
    const n = opcoes.length;
    let destino: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") destino = (i + 1) % n;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") destino = i <= 0 ? n - 1 : i - 1;
    if (destino === null) return;
    e.preventDefault();
    const proximo = opcoes[destino].valor;
    aoMudar(proximo);
    botoes.current.get(proximo)?.focus();
  };

  return (
    <div role="radiogroup" aria-labelledby={rotuladoPor} className={s.opcoes} onKeyDown={andar}>
      {opcoes.map((o, i) => {
        const marcado = valor === o.valor;
        return (
          <button
            key={o.valor}
            ref={(el) => {
              if (el) botoes.current.set(o.valor, el);
              else botoes.current.delete(o.valor);
            }}
            type="button"
            role="radio"
            aria-checked={marcado}
            // Sem nada marcado, o Tab entra pela primeira.
            tabIndex={marcado || (valor === null && i === 0) ? 0 : -1}
            data-testid={testId}
            onClick={() => aoMudar(o.valor)}
            className={s.opcao}
          >
            <span className={s.marca} aria-hidden="true" />
            <span>
              <span className={s.titulo}>{o.rotulo}</span>
              <span className={s.dica}>{o.dica}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
