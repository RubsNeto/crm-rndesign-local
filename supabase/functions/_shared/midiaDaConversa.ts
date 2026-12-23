// Baixa o arquivo de uma mensagem já gravada, guarda no bucket privado e, no
// áudio, transcreve. Vale para a mensagem recebida e para a que a equipe mandou
// pelo celular, nos três provedores. Falha aqui nunca apaga a mensagem.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  extensaoDeAudio, resolverChaveElevenLabs, salvarAudioNoBucket, salvarMidiaNoBucket, transcreverAudio,
} from "./audio.ts";
import { type Arquivo, PREVIA_DO_AUDIO } from "./mensagemDaConversa.ts";
import { cortar } from "./cortar.ts";

export type Baixar = () => Promise<{ bytes: Uint8Array; mimetype: string } | null>;

export interface MensagemGravada {
  id: string;
  orgId: string;
  conversaId: string;
  /** O arquivo leva o id do provedor no caminho: a reentrega do mesmo aviso não sobe outro. */
  idNoProvedor: string | null;
}

/** "Orçamento final.pdf" vira "Orcamento_final.pdf": o bucket não aceita acento nem espaço. */
function nomeDeArquivo(nome: string): string {
  return nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]/g, "_");
}

/** Devolve a transcrição do áudio, quando há. */
export async function completarArquivo(
  admin: SupabaseClient, mensagem: MensagemGravada, arquivo: Arquivo, baixar: Baixar,
): Promise<string | null> {
  const baixado = await baixar();
  if (!baixado) return null;
  const { orgId, conversaId } = mensagem;
  const mimetype = arquivo.mimetype || baixado.mimetype;
  const pastaDaMensagem = nomeDeArquivo(mensagem.idNoProvedor ?? mensagem.id);

  if (arquivo.tipo !== "audio") {
    const nome = nomeDeArquivo(arquivo.nome ?? "") || `arquivo.${arquivo.ext}`;
    const caminho = await salvarMidiaNoBucket(
      admin, orgId, conversaId, arquivo.pasta, baixado.bytes, `${pastaDaMensagem}/${nome}`, mimetype,
    );
    if (caminho) await admin.from("conversation_messages").update({ media_url: caminho }).eq("id", mensagem.id);
    return null;
  }

  const caminho = await salvarAudioNoBucket(
    admin, orgId, conversaId, baixado.bytes, `${pastaDaMensagem}.${extensaoDeAudio(mimetype)}`, mimetype,
  );
  // O áudio já dá para ouvir enquanto a transcrição não chega.
  if (caminho) await admin.from("conversation_messages").update({ media_url: caminho }).eq("id", mensagem.id);
  const transcricao = await transcreverAudio(baixado.bytes, mimetype, await resolverChaveElevenLabs(admin, orgId));
  if (!transcricao) return null;
  await admin.from("conversation_messages").update({ content: transcricao }).eq("id", mensagem.id);
  // Só se a lista ainda mostra este áudio: a pessoa pode ter escrito depois dele.
  await admin.from("conversations").update({ last_message_preview: cortar(transcricao, 120) })
    .eq("id", conversaId).eq("last_message_preview", PREVIA_DO_AUDIO);
  return transcricao;
}
