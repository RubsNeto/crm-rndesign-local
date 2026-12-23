import { useEffect, useRef, useState } from "react";
import { useTextoComPausa } from "@/hooks/useTextoComPausa";

/**
 * O texto da busca guardado no endereço, junto dos filtros: abrir uma ficha e voltar mantém o que a
 * pessoa procurava. O campo responde na hora, e o endereço só acompanha quando a digitação para,
 * porque o Safari recusa muitas trocas seguidas do histórico. Se o endereço muda por fora (o menu,
 * o "voltar"), o campo acompanha.
 */
export function useBuscaNoEndereco(noEndereco: string, gravar: (busca: string) => void) {
  const [texto, setTexto] = useState(noEndereco);
  /** O texto depois da pausa: o que vai para o servidor e para o endereço. */
  const parado = useTextoComPausa(texto);
  // O último valor igual nos dois lados: quem ficou diferente dele foi quem mudou.
  const igual = useRef(noEndereco);
  const gravarAgora = useRef(gravar);
  gravarAgora.current = gravar;

  useEffect(() => {
    if (noEndereco === igual.current) return;
    igual.current = noEndereco;
    setTexto(noEndereco);
  }, [noEndereco]);

  useEffect(() => {
    const busca = parado.trim();
    if (busca === igual.current.trim()) return;
    igual.current = busca;
    gravarAgora.current(busca);
  }, [parado]);

  return { texto, setTexto, parado };
}
