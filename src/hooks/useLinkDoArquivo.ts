import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "whatsapp-media";
/** Uma hora cobre a visualização sem deixar o link circulando. */
const VALIDADE_SEGUNDOS = 3600;
const RENOVA_ANTES_MS = 50 * 60_000;

/**
 * O endereço para abrir um arquivo da conversa. O bucket é privado e a mensagem guarda o caminho:
 * o link é assinado na hora. O que saiu por um endereço público já vem pronto.
 */
export function useLinkDoArquivo(caminho: string): { link: string | null; falhou: boolean } {
  const pronto = /^https?:\/\//i.test(caminho);
  const assinado = useQuery({
    queryKey: ["arquivo-da-conversa", caminho],
    enabled: !pronto,
    staleTime: RENOVA_ANTES_MS,
    gcTime: RENOVA_ANTES_MS,
    refetchOnMount: true,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(caminho, VALIDADE_SEGUNDOS);
      if (error || !data?.signedUrl) throw error ?? new Error("Arquivo sem endereço.");
      return data.signedUrl;
    },
  });
  return pronto ? { link: caminho, falhou: false } : { link: assinado.data ?? null, falhou: assinado.isError };
}
