import { useId, type CSSProperties, type SVGProps } from "react";
import { cx, type Classes } from "../cx";
import { ESPESSURA_DO_MEIO, LETRAS, LUGAR_DAS_LETRAS, MEIO_DAS_LETRAS, TRACO_PEQUENO } from "./desenho";
import estilos from "./Simbolo.module.css";

const s = estilos as Classes<"simbolo" | "marca" | "olho" | "letras" | "corre" | "desenho" | "check" | "pontos">;

/**
 * dormindo: cinza, de olho fechado (antes de conectar) · carregando: as letras se escrevem
 * (validação, preparo) · check: elas viram o check · acordada: elas acesas no navy ·
 * fala: três pontos (com `digitando`, eles pulam em onda). As letras são as da marca
 * (`desenho.ts`).
 */
export type EstadoSimbolo = "dormindo" | "carregando" | "check" | "acordada" | "fala";

export const ESTADOS_SIMBOLO: readonly EstadoSimbolo[] = ["dormindo", "carregando", "check", "acordada", "fala"];

export const ROTULOS_SIMBOLO: Record<EstadoSimbolo, string> = {
  dormindo: "Assistente, dormindo",
  carregando: "Assistente, carregando",
  check: "Assistente, tudo certo",
  acordada: "Assistente, acordada",
  fala: "Assistente, falando",
};

export const ROTULO_DIGITANDO = "Assistente, digitando";

/** Os traços iguais em toda marca (viewBox 0 0 100 100). */
export const TRACOS_SIMBOLO = {
  olho: "M33 55Q50 67 67 55",
  check: "M29 52L44 67L71 35",
} as const;

/**
 * Folga para o lado medido na tela: o avatar de 40 px, medido no meio de uma escala de
 * entrada, pode vir com 39,4. Nenhum símbolo usa um lado entre 36 e 40.
 */
const FOLGA_DA_MEDIDA = 2;

/** letras: as da marca, cheias · traco: o desenho de um traço só, nos tamanhos em que elas não se leem. */
export type DesenhoSimbolo = "letras" | "traco";

export function desenhoDoSimbolo(tamanho: number): DesenhoSimbolo {
  return TRACO_PEQUENO && tamanho < TRACO_PEQUENO.abaixoDe - FOLGA_DA_MEDIDA ? "traco" : "letras";
}

/** As letras da marca, cheias e no lugar delas, para um `<svg viewBox="0 0 100 100">`. A cor vem do `fill`. */
export function LetrasDaMarca(props: SVGProps<SVGGElement>) {
  return (
    <g {...props} transform={LUGAR_DAS_LETRAS}>
      {LETRAS.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
}

/** Centros dos três pontos da fala. */
export const PONTOS_SIMBOLO: readonly (readonly [number, number])[] = [
  [31, 52],
  [50, 52],
  [69, 52],
];

/** Espessura do traço por lado: o desenho fica mais grosso nos tamanhos pequenos para não sumir. */
export function espessuraSimbolo(tamanho: number): { traco: number; olho: number; ponto: number } {
  if (tamanho <= 20) return { traco: 12, olho: 11, ponto: 8 };
  if (tamanho <= 28) return { traco: 11, olho: 10, ponto: 7.5 };
  return { traco: 10, olho: 9, ponto: 7 };
}

export type PropsSimbolo = {
  estado?: EstadoSimbolo;
  /** Lado do quadrado em px (20, 28, 36, 40, 44, 52, 56, 96, 112, 144). Padrão 40. */
  tamanho?: number;
  /** Só em `fala`: os três pontos pulam em onda (o "digitando" do chat). */
  digitando?: boolean;
  /** Nome acessível. Padrão (também com ""): o do estado ("Assistente, carregando"). */
  rotulo?: string;
  /** Ao lado do nome já escrito, o símbolo é decoração: `aria-hidden`. */
  decorativo?: boolean;
  className?: string;
  id?: string;
  style?: CSSProperties;
  /** `data-*` repassados ao quadrado (alvo do voo entre telas, `data-testid`). */
  [dado: `data-${string}`]: string | undefined;
};

/**
 * O símbolo da assistente: as letras da marca, acesas, dentro de um quadrado arredondado
 * navy (raio de 30% do lado; nunca um círculo). Um componente só para todos os estados: os
 * cinco desenhos ficam sempre no SVG e trocar `estado` cruza um no outro (opacidade e
 * escala); a cor do quadrado muda em 0,5 s. Com `prefers-reduced-motion`, a troca é na
 * hora e nada fica em laço.
 *
 * O elemento raiz (o quadrado, com `data-estado`) é quem tem o `background`: quem
 * precisar mudar o quadrado por fora (a sombra na fusão do canal) mira `[data-estado]`.
 *
 * A raiz também leva `data-desenho` ("letras" ou "traco"). Com as letras, o carregando as
 * escreve: um traço grosso pelo meio delas, recortado pela forma delas. O recorte de cada
 * símbolo tem id próprio, porque vários ficam na tela juntos (o voo e o destino).
 */
export function Simbolo({
  estado = "acordada",
  tamanho = 40,
  digitando = false,
  rotulo,
  decorativo = false,
  className,
  id,
  style,
  ...dados
}: PropsSimbolo) {
  // O id do recorte vira `url(#...)`: só letras, números, `-` e `_`.
  const recorte = `letras-recorte-${useId().replace(/[^\w-]/g, "")}`;
  const acessivel = decorativo
    ? ({ "aria-hidden": true } as const)
    : ({
        role: "img",
        // `||`, não `??`: rótulo vazio cai no do estado (para esconder, use `decorativo`).
        "aria-label": rotulo || (estado === "fala" && digitando ? ROTULO_DIGITANDO : ROTULOS_SIMBOLO[estado]),
      } as const);
  const e = espessuraSimbolo(tamanho);
  const desenho = desenhoDoSimbolo(tamanho);

  return (
    <span
      {...dados}
      {...acessivel}
      id={id}
      className={cx(s.simbolo, className)}
      data-estado={estado}
      data-desenho={desenho}
      data-digitando={(estado === "fala" && digitando) || undefined}
      style={{ width: tamanho, height: tamanho, ...style }}
    >
      <svg className={s.marca} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <path className={s.olho} data-marca="olho" d={TRACOS_SIMBOLO.olho} strokeWidth={e.olho} />
        {desenho === "letras" ? (
          <>
            <defs>
              <clipPath id={recorte}>
                {LETRAS.map((d) => (
                  <path key={d} d={d} />
                ))}
              </clipPath>
            </defs>
            <g className={s.letras} data-marca="letras">
              <LetrasDaMarca />
            </g>
            <g className={s.corre} data-marca="corre">
              <g transform={LUGAR_DAS_LETRAS}>
                <g clipPath={`url(#${recorte})`}>
                  <path className={s.desenho} d={MEIO_DAS_LETRAS} pathLength={100} strokeWidth={ESPESSURA_DO_MEIO} />
                </g>
              </g>
            </g>
          </>
        ) : (
          <>
            <path className={s.letras} data-marca="letras" d={TRACO_PEQUENO?.d} strokeWidth={e.traco} />
            <path className={s.corre} data-marca="corre" d={TRACO_PEQUENO?.d} pathLength={100} strokeWidth={e.traco} />
          </>
        )}
        <path className={s.check} data-marca="check" d={TRACOS_SIMBOLO.check} pathLength={100} strokeWidth={e.traco} />
        <g className={s.pontos} data-marca="pontos">
          {PONTOS_SIMBOLO.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r={e.ponto} />
          ))}
        </g>
      </svg>
    </span>
  );
}
