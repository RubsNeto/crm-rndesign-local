import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { Conversation } from "@/hooks/useConversations";
import {
  acharConversa, comMudanca, ehPendente, encaixar, linhasLidas, mudarConversa, mudarNasListas, naOrdem, trocarConversa,
  type PaginasDeConversas,
} from "./listaDeConversas";

/** As conversas que já estão no navegador, mudadas no lugar. */
const conversa = (id: string, extra: Partial<Conversation> = {}) =>
  ({ id, status: "ai_active", contact_id: null, contact: null, aguardando_desde: null, last_message_at: null, ...extra }) as Conversation;
const paginas = (...linhas: Conversation[][]): PaginasDeConversas => ({
  pages: linhas.map((l, i) => ({ linhas: l, fim: i === linhas.length - 1 })), pageParams: linhas.map((_, i) => i * 50),
});
const ids = (conversas: readonly Conversation[]) => conversas.map((c) => c.id);

describe("quem espera por uma pessoa", () => {
  it("é a conversa assumida em que o cliente falou por último", () => {
    const desde = "2026-12-21T10:00:00Z";
    expect(ehPendente(conversa("a", { status: "human_takeover", aguardando_desde: desde }))).toBe(true);
    // Lida não quer dizer respondida: o que conta é quem falou por último.
    expect(ehPendente(conversa("a", { status: "human_takeover", unread_count: 3 }))).toBe(false);
    expect(ehPendente(conversa("a", { status: "ai_active", aguardando_desde: desde }))).toBe(false);
  });
});

describe("a ordem da lista", () => {
  const nova = conversa("nova", { last_message_at: "2026-12-21T12:00:00Z" });
  const velha = conversa("velha", { last_message_at: "2026-12-21T10:00:00Z", status: "human_takeover", aguardando_desde: "2026-12-21T10:00:00Z" });
  const vazia = conversa("vazia");

  it("a última mensagem primeiro, e a conversa sem mensagem no fim", () => {
    expect(ids(naOrdem([vazia, velha, nova], false))).toEqual(["nova", "velha", "vazia"]);
  });

  it("no Modo foco, quem espera por uma pessoa vem antes", () => {
    expect(ids(naOrdem([vazia, nova, velha], true))).toEqual(["velha", "nova", "vazia"]);
  });

  it("no empate, vale o id, como no servidor", () => {
    expect(ids(naOrdem([conversa("b"), conversa("a")], false))).toEqual(["a", "b"]);
  });
});

describe("as páginas lidas", () => {
  it("quem subiu na lista entre uma leitura e outra não aparece duas vezes", () => {
    expect(ids(linhasLidas(paginas([conversa("a"), conversa("b")], [conversa("b"), conversa("c")])))).toEqual(["a", "b", "c"]);
  });

  it("o que o servidor disse entra, troca ou sai", () => {
    const antes = paginas([conversa("a"), conversa("b")], [conversa("c")]);
    const depois = encaixar(antes, ["b", "c", "d"], [conversa("c", { unread_count: 2 }), conversa("d")]);
    // "a" não foi perguntada: fica. "b" não veio: saiu do filtro.
    expect(ids(linhasLidas(depois))).toEqual(["d", "a", "c"]);
    expect(linhasLidas(depois).find((c) => c.id === "c")?.unread_count).toBe(2);
    expect(ids(linhasLidas(antes))).toEqual(["a", "b", "c"]);
  });
});

describe("a mudança de uma conversa", () => {
  const ana = { id: "ct1", first_name: "Ana", last_name: null, avatar_url: null };

  it("mantém o contato que está na tela, porque o tempo real não o manda", () => {
    const antes = conversa("a", { contact_id: "ct1", contact: ana });
    expect(comMudanca(antes, { contact_id: "ct1", unread_count: 1 })).toMatchObject({ contact: ana, unread_count: 1 });
  });

  it("com outro contato, o nome antigo sai na hora: seria o de outra pessoa", () => {
    const antes = conversa("a", { contact_id: "ct1", contact: ana });
    expect(comMudanca(antes, { contact_id: "ct2" }).contact).toBeNull();
    const bia = { ...ana, id: "ct2", first_name: "Bia" };
    expect(comMudanca(antes, { contact_id: "ct2", contact: bia }).contact).toBe(bia);
  });

  it("só troca o objeto quando a conversa está ali: sem isso, tudo se redesenharia a cada mensagem", () => {
    const dados = paginas([conversa("a")], [conversa("b")]);
    const lista = [conversa("a")];
    expect(trocarConversa(dados, "z", (c) => c)).toBe(dados);
    expect(trocarConversa(lista, "z", (c) => c)).toBe(lista);
    const depois = trocarConversa(dados, "b", (c) => ({ ...c, unread_count: 5 })) as PaginasDeConversas;
    expect(depois.pages[0]).toBe(dados.pages[0]);
    expect(depois.pages[1].linhas[0].unread_count).toBe(5);
  });

  it("não quebra com o que não é conversa: a contagem, a lista ainda sem leitura", () => {
    for (const dados of [undefined, null, { porConta: [], abertas: 1 }]) {
      expect(trocarConversa(dados, "a", () => null)).toBe(dados);
    }
  });
});

describe("em toda tela que mostra a conversa", () => {
  const comListas = () => {
    const cliente = new QueryClient();
    cliente.setQueryData(["conversations", "org-1", "lista", { busca: "" }], paginas([conversa("a"), conversa("b")]));
    cliente.setQueryData(["conversations", "org-1", "do-contato", "ct1"], [conversa("a")]);
    cliente.setQueryData(["conversations", "org-1", "contagem"], { porConta: [], abertas: 2 });
    cliente.setQueryData(["conversation", "a"], conversa("a"));
    return cliente;
  };
  const lista = (c: QueryClient) => linhasLidas(c.getQueryData(["conversations", "org-1", "lista", { busca: "" }])!);
  const doNegocio = (c: QueryClient) => c.getQueryData<Conversation[]>(["conversations", "org-1", "do-contato", "ct1"])!;

  it("muda na lista, na aba do negócio e na conversa aberta", () => {
    const c = comListas();
    mudarConversa(c, "org-1", "a", { status: "human_takeover" });
    expect(lista(c)[0].status).toBe("human_takeover");
    expect(doNegocio(c)[0].status).toBe("human_takeover");
    expect(c.getQueryData<Conversation>(["conversation", "a"])?.status).toBe("human_takeover");
    expect(c.getQueryData(["conversations", "org-1", "contagem"])).toEqual({ porConta: [], abertas: 2 });
  });

  it("null tira das listas a que não é mais da pessoa", () => {
    const c = comListas();
    mudarNasListas(c, "org-1", "a", null);
    expect(ids(lista(c))).toEqual(["b"]);
    expect(doNegocio(c)).toEqual([]);
  });

  it("acha a conversa em qualquer lista, e só nas da própria empresa", () => {
    const c = comListas();
    expect(acharConversa(c, "org-1", "b")?.id).toBe("b");
    expect(acharConversa(c, "org-1", "z")).toBeUndefined();
    expect(acharConversa(c, "org-2", "b")).toBeUndefined();
  });
});
