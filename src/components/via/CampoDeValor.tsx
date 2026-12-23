import { forwardRef, type ChangeEvent, type ComponentProps, type FocusEvent } from "react";
import { Input } from "@/components/ui/input";
import { conferirValor, valorNoCampo } from "@/lib/valor";
import { Campo, type PropsCampo } from "./Campo";

interface PropsDoValor {
  /** O texto do campo. Quem salva lê com `conferirValor` (`src/lib/valor.ts`). */
  valor: string;
  aoMudar: (texto: string) => void;
  /** Dinheiro mostra os centavos ("1.500,00"); quantidade e taxa, não ("1.500"). */
  centavos?: boolean;
}

type Trocadas = "value" | "defaultValue" | "onChange" | "type" | "inputMode" | "min" | "max" | "step";

/**
 * Texto, e não `type="number"`: nele o navegador lia "1.500" como um e meio, e o negócio de
 * R$ 1.500 era salvo por R$ 1,50 (AOV-1). Ao sair do campo o número aparece por extenso,
 * para a pessoa conferir antes de salvar. O que não dá para entender fica como foi digitado.
 */
function propsDoValor(
  { valor, aoMudar, centavos = true }: PropsDoValor,
  aoSair?: (e: FocusEvent<HTMLInputElement>) => void,
) {
  return {
    type: "text",
    inputMode: "decimal" as const,
    autoComplete: "off",
    value: valor,
    onChange: (e: ChangeEvent<HTMLInputElement>) => aoMudar(e.target.value),
    onBlur: (e: FocusEvent<HTMLInputElement>) => {
      const { numero } = conferirValor(valor);
      if (numero !== null) {
        const porExtenso = valorNoCampo(numero, centavos);
        if (porExtenso !== valor) aoMudar(porExtenso);
      }
      aoSair?.(e);
    },
  };
}

/** Campo de dinheiro (ou de outro número com milhar) da identidade, com rótulo e erro. */
export const CampoDeValor = forwardRef<HTMLInputElement, Omit<PropsCampo, Trocadas> & PropsDoValor>(
  function CampoDeValor({ valor, aoMudar, centavos, onBlur, ...campo }, ref) {
    return <Campo {...campo} {...propsDoValor({ valor, aoMudar, centavos }, onBlur)} ref={ref} />;
  },
);

/** O mesmo campo nas janelas que ainda usam o `Input` do shadcn: só a caixa, sem rótulo nem erro. */
export const EntradaDeValor = forwardRef<HTMLInputElement, Omit<ComponentProps<"input">, Trocadas | "ref"> & PropsDoValor>(
  function EntradaDeValor({ valor, aoMudar, centavos, onBlur, ...entrada }, ref) {
    return <Input {...entrada} {...propsDoValor({ valor, aoMudar, centavos }, onBlur)} ref={ref} />;
  },
);
