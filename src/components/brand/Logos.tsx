import type { ReactNode } from "react";

/*
 * Os logos das ferramentas (canais, CRMs, provedores) nos cartões e nas listas. Na edição da
 * Viver de IA estes lugares não levam logo: fica o ícone de sempre, ou só o nome. A edição do
 * Subido troca este arquivo pelo que desenha os logos; quem usa não muda.
 */

type PropsLogos = {
  /** As ferramentas, na ordem ("whatsapp", "twilio", "hubspot"...). */
  ids: readonly string[];
  size?: number;
  className?: string;
  testId?: string;
  /** O que fica no lugar quando não há logo. */
  senao?: ReactNode;
};

/** Os logos de uma ou mais ferramentas. São enfeite: o nome está sempre escrito ao lado. */
export function Logos({ senao = null }: PropsLogos) {
  return <>{senao}</>;
}

/** O nome da ferramenta, com o logo ao lado na edição que mostra logos. */
export function NomeComLogo({ nome }: { id: string; nome: string }) {
  return <>{nome}</>;
}
