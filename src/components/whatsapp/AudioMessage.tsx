import { useLinkDoArquivo } from "@/hooks/useLinkDoArquivo";

/** Player de um áudio da conversa. */
export function AudioMessage({ path, escuro }: { path: string; escuro: boolean }) {
  const { link, falhou } = useLinkDoArquivo(path);
  if (!link) {
    return (
      <p className="text-xs" style={{ color: escuro ? "rgba(255,255,255,0.75)" : "var(--via-text-muted)" }}>
        {falhou ? "Áudio indisponível" : "Carregando áudio…"}
      </p>
    );
  }
  return <audio controls src={link} className="w-full max-w-[240px]" preload="none" />;
}
