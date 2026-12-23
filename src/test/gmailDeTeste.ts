import type { Linha } from "./functionDeTeste.ts";

/**
 * O Gmail de mentira, para as functions de e-mail no `deno test`: guarda as mensagens da caixa,
 * envia, lista e devolve cada uma, e recusa a conversa que não é dela. Também responde pelo login.
 *
 *   const gmail = caixaDoGmail("eu@empresa.com");
 *   const banco = usarBanco({ ...contaDeEmail("eu@empresa.com"), contacts: [] }, { rpcs: RPCS, rede: gmail.rede });
 */
export interface Mensagem {
  id: string;
  threadId: string;
  internalDate?: string;
  labelIds?: string[];
  payload: { headers: { name: string; value: string }[] } & Record<string, unknown>;
}

const base64 = (texto: string) => btoa(String.fromCharCode(...new TextEncoder().encode(texto))).replace(/\+/g, "-").replace(/\//g, "_");
const doBase64 = (dados: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(dados.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** Uma mensagem recebida. O corpo é texto puro, salvo se vier `html`. */
export function mensagem(id: string, { threadId = id, de = "Ana <ana@cliente.com>", para = "eu@empresa.com", data = "Mon, 9 Nov 2026 10:00:00 -0300", assunto = "Proposta", texto = "Oi", html = "", internalDate = "" } = {}): Mensagem {
  const parte = html ? { mimeType: "text/html", body: { data: base64(html) } } : { mimeType: "text/plain", body: { data: base64(texto) } };
  return {
    id, threadId, internalDate,
    payload: {
      mimeType: "multipart/alternative", parts: [parte],
      headers: [
        { name: "From", value: de }, { name: "To", value: para }, { name: "Subject", value: assunto },
        { name: "Date", value: data }, { name: "Message-Id", value: `<${id}@mail.gmail.com>` },
      ],
    },
  };
}

export function caixaDoGmail(endereco: string, mensagens: Mensagem[] = []) {
  const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
  const caixa = {
    mensagens,
    /** O texto cru de cada e-mail enviado, com os cabeçalhos. */
    enviados: [] as { raw: string; threadId?: string }[],
    lidas: 0,
    async rede(url: string, pedido: Request): Promise<Response> {
      if (url.includes("/auth/v1/user")) return json({ id: "u1", aud: "authenticated" });
      if (url.startsWith("https://api.resend.com/")) return json({ id: "re_1" });
      const caminho = new URL(url).pathname.split("/users/me/")[1] ?? "";
      if (caminho === "messages/send") {
        const corpo = await pedido.json() as { raw: string; threadId?: string };
        const raw = doBase64(corpo.raw);
        caixa.enviados.push({ raw, threadId: corpo.threadId });
        const id = `enviado${caixa.enviados.length}`;
        const cabecalho = (nome: string) => new RegExp(`^${nome}: (.*)$`, "m").exec(raw)?.[1].trim();
        const nova = mensagem(id, { threadId: corpo.threadId ?? id, de: endereco, para: cabecalho("To"), assunto: cabecalho("Subject"), html: raw.split("\r\n\r\n")[1] });
        caixa.mensagens.unshift(nova);
        return json({ id, threadId: nova.threadId });
      }
      if (caminho === "messages") return json({ messages: caixa.mensagens.map(({ id, threadId }) => ({ id, threadId })) });
      const [tipo, id] = caminho.split("/");
      if (tipo === "messages") {
        caixa.lidas++;
        return json(caixa.mensagens.find((m) => m.id === id));
      }
      const daConversa = caixa.mensagens.filter((m) => m.threadId === decodeURIComponent(id));
      return daConversa.length > 0 ? json({ id, messages: daConversa }) : json({ error: { code: 404, message: "Requested entity was not found." } }, 404);
    },
  };
  return caixa;
}

/** A pessoa logada (u1, da org-1) com a caixa dela conectada. */
export function contaDeEmail(endereco: string): Record<string, Linha[]> {
  return {
    profiles: [{ id: "u1", org_id: "org-1", is_active: true, is_approved: true }],
    email_connections: [{
      id: "cx1", org_id: "org-1", user_id: "u1", email: endereco, is_active: true,
      access_token: "token-de-teste", refresh_token: null, token_expiry: "2999-01-01T00:00:00Z",
    }],
  };
}

/** Administrador, dentro do teto de envios e, com `resend`, com a chave dele cadastrada. */
export const rpcsDoEmail = ({ admin = true, resend = false } = {}) => ({
  has_role: () => admin,
  reservar_pedido_de_token: () => true,
  get_org_api_key: () => (resend ? "re_chave" : null),
});
