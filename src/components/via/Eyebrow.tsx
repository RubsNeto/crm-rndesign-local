import type { ReactNode } from "react";
import { cx, type Classes } from "./cx";
import estilos from "./Eyebrow.module.css";

const s = estilos as Classes<"eyebrow">;

/** O rótulo pequeno, em maiúsculas, acima de um título. É texto comum: a tela continua com um h1 só. */
export function Eyebrow({ children, className, testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <p className={cx(s.eyebrow, className)} data-testid={testId}>
      {children}
    </p>
  );
}
