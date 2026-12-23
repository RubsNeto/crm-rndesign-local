import type { ReactNode } from "react";
import { Marca } from "@/components/Marca";
import type { Classes } from "@/components/via";
import { CANAL } from "@/lib/marca";
import barraCss from "./BarraEtapas.module.css";
import paginaCss from "./Setup.module.css";

const barra = barraCss as Classes<"barra" | "marca" | "logo" | "narrativa" | "titulo" | "descricao">;
const pagina = paginaCss as Classes<"pagina" | "palco">;

/** No Subido, o primeiro acesso tem um painel ao lado do conteúdo; na Viver de IA, uma barra em cima. */
export const EM_PAINEL = CANAL === "subido";

/** A marca da barra e, no painel, o que a pessoa vai conseguir. */
export function MarcaDaMoldura({ titulo, descricao, testId }: { titulo: string; descricao: string; testId?: string }) {
  return (
    <>
      <div className={barra.marca}>
        <Marca testId={testId} produto="Flow CRM" className={barra.logo} />
      </div>
      {EM_PAINEL ? (
        <div className={barra.narrativa}>
          <p className={barra.titulo}>{titulo}</p>
          <p className={barra.descricao}>{descricao}</p>
        </div>
      ) : null}
    </>
  );
}

/** A moldura de uma tela cheia sem etapas (a volta do login do Zernio): a marca e o resultado no meio. */
export function MolduraOnboarding({ titulo, descricao, children, testId }: {
  titulo: string;
  descricao: string;
  children: ReactNode;
  testId?: string;
}) {
  if (!EM_PAINEL) {
    return (
      <div className="via-conversa-fundo flex min-h-[100dvh] flex-col" data-testid={testId}>
        <header className="flex items-center px-6 py-4 sm:px-8">
          <Marca />
        </header>
        <main className="flex flex-1 items-center justify-center px-6 pb-[12vh]">{children}</main>
      </div>
    );
  }
  return (
    <div data-identidade="via" className={pagina.pagina} data-testid={testId}>
      <header className={barra.barra}>
        <MarcaDaMoldura titulo={titulo} descricao={descricao} />
      </header>
      <main className={pagina.palco}>
        <div className="flex w-full flex-1 items-center justify-center px-6 pb-[12vh] pt-10">{children}</div>
      </main>
    </div>
  );
}
