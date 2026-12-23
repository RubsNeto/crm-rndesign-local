import { Download, FileText } from "lucide-react";
import { useLinkDoArquivo } from "@/hooks/useLinkDoArquivo";

/** Imagem, vídeo ou documento da conversa: foto de cliente costuma ser comprovante ou o produto. */
export function MediaMessage({
  path,
  tipo,
  escuro,
}: {
  path: string;
  tipo: "image" | "video" | "document";
  escuro: boolean;
}) {
  const { link, falhou } = useLinkDoArquivo(path);
  if (!link) {
    return (
      <p className="text-xs" style={{ color: escuro ? "rgba(255,255,255,0.75)" : "var(--via-text-muted)" }}>
        {falhou ? "Arquivo indisponível" : "Carregando arquivo…"}
      </p>
    );
  }

  if (tipo === "image") {
    return (
      // Abre em nova aba: dentro da bolha a imagem fica pequena demais para ler
      // um comprovante ou um documento fotografado.
      <a href={link} target="_blank" rel="noreferrer">
        <img
          src={link}
          alt="Imagem da conversa"
          className="max-h-64 w-full rounded-lg object-cover"
          loading="lazy"
        />
      </a>
    );
  }

  if (tipo === "video") {
    return <video src={link} controls className="max-h-64 w-full rounded-lg" />;
  }

  const nome = nomeDoArquivo(path);
  return (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm underline underline-offset-2"
      style={{ color: escuro ? "var(--via-white)" : "var(--via-text-primary)" }}
    >
      <FileText className="h-4 w-4 shrink-0" strokeWidth={1.5} />
      <span className="min-w-0 flex-1 truncate">{nome}</span>
      <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
    </a>
  );
}

/** O nome que o arquivo tinha: o caminho guarda a hora na frente dele. */
function nomeDoArquivo(caminho: string): string {
  const fim = caminho.split(/[?#]/)[0].split("/").pop() || "arquivo";
  try {
    return decodeURIComponent(fim).replace(/^\d+-/, "");
  } catch {
    return fim;
  }
}
