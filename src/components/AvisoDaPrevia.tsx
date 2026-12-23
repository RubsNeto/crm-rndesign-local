import type { ReactNode } from "react";
import { Aviso } from "@/components/via/Aviso";
import { naPrevia } from "@/lib/previa";

/**
 * Na prévia do Lovable, o link copiado só abre para quem é dono do projeto: diz isso antes de a
 * pessoa mandar para alguém. `children` é o que fazer. Fora da prévia, não aparece.
 */
export function AvisoDaPrevia({ children }: { children: ReactNode }) {
  if (!naPrevia()) return null;
  return (
    <Aviso tom="atencao" compacto>
      Você está na prévia do Lovable, que só abre para você. {children}
    </Aviso>
  );
}
