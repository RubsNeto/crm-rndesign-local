import { useEffect, useId, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface AoVivo<Linha> {
  /** O nome do canal. null: nada para ouvir ainda. */
  canal: string | null;
  tabela: "conversations" | "conversation_messages";
  filtro: string;
  /** Há uma leitura a caminho. O que chega espera por ela: a resposta apagaria a mudança. */
  lendo: boolean;
  /** Uma linha nova ou mudada, inteira. */
  aoMudar: (linha: Linha) => void;
  /** Uma vez, com a tela lida e o canal aberto: busca o que mudou entre uma coisa e outra. */
  aoEntrar: () => void;
  /** O canal caiu e voltou: o que passou nesse meio não foi visto, e a tela lê de novo. */
  aoVoltar: () => void;
}

/** O tempo real de uma tela que muda no lugar, sem ler tudo de novo a cada aviso. */
export function useAoVivo<Linha extends { id: string }>({ canal, tabela, filtro, lendo, aoMudar, aoEntrar, aoVoltar }: AoVivo<Linha>): void {
  const instancia = useId();
  const [aberto, setAberto] = useState<string | null>(null);
  const esperando = useRef<Linha[]>([]);
  const alcancado = useRef<string | null>(null);
  const atual = useRef({ lendo, aoMudar, aoEntrar, aoVoltar });
  atual.current = { lendo, aoMudar, aoEntrar, aoVoltar };

  useEffect(() => {
    if (!canal) return;
    esperando.current = [];
    alcancado.current = null;
    let entrou = false;
    const assinatura = supabase
      .channel(`${canal}:${instancia}`)
      .on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: filtro }, (aviso) => {
        const linha = aviso.new as Partial<Linha>;
        if (!linha?.id) return;
        if (atual.current.lendo) esperando.current.push(linha as Linha);
        else atual.current.aoMudar(linha as Linha);
      })
      .subscribe((estado) => {
        if (estado !== "SUBSCRIBED") return;
        if (entrou) atual.current.aoVoltar();
        entrou = true;
        setAberto(canal);
      });
    return () => {
      supabase.removeChannel(assinatura);
    };
  }, [canal, tabela, filtro, instancia]);

  useEffect(() => {
    if (lendo) return;
    const chegaram = esperando.current;
    esperando.current = [];
    for (const linha of chegaram) atual.current.aoMudar(linha);
    if (aberto !== canal || !canal || alcancado.current === canal) return;
    alcancado.current = canal;
    atual.current.aoEntrar();
  }, [lendo, aberto, canal]);
}
