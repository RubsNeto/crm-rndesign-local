// As telas que o assistente pode abrir (_interno/docs/spec-assistente-abrir-tela.md): as
// áreas do menu e os itens de Configurações. Puro e sem nenhum import: o app
// importa este mesmo arquivo, e o tsc do app não pode puxar o ai.ts do Deno.
// Um teste confere o catálogo contra as AREAS (src/components/casca/areas.ts)
// e contra os itens de Configurações (src/components/settings/catalogo.ts).

export interface TelaDoApp {
  /** Área: o id da área do menu. Item de Configurações: "config-<item>". */
  id: string;
  /** O nome que a pessoa vê; a resposta diz "Abri <rotulo>." */
  rotulo: string;
  /** A rota do app, sem busca nem âncora. */
  caminho: string;
  /** Só administrador abre (como no catálogo do app: Area.soAdmin e o `admin` do item). */
  soAdmin: boolean;
  /** Só nos itens de Configurações: o segmento do item (/settings/<aba>). */
  aba?: string;
}

const area = (id: string, rotulo: string, caminho: string, soAdmin = false): TelaDoApp => ({ id, rotulo, caminho, soAdmin });
// Item de Configurações é de administrador, menos o que é da própria pessoa: o perfil, os
// avisos e o calendário dela.
const aba = (valor: string, titulo: string, soAdmin = true): TelaDoApp => ({
  id: `config-${valor}`,
  rotulo: `Configurações › ${titulo}`,
  caminho: `/settings/${valor}`,
  soAdmin,
  aba: valor,
});

/** As áreas na ordem do menu, depois os itens na ordem de Configurações. */
export const TELAS_DO_APP: readonly TelaDoApp[] = [
  area("dashboard", "Dashboard", "/dashboard"),
  area("negocios", "Negócios", "/deals"),
  area("contatos", "Contatos", "/contacts"),
  area("empresas", "Empresas", "/companies"),
  area("tarefas", "Tarefas", "/tasks"),
  area("agenda", "Agenda", "/agenda"),
  area("produtos", "Produtos/Serviços", "/products"),
  area("whatsapp", "WhatsApp", "/whatsapp"),
  area("email", "Email", "/inbox"),
  area("voz", "Voz", "/voz"),
  area("metas", "Metas", "/sales-goals"),
  area("configuracoes", "Configurações", "/settings"),
  area("ajuda", "Ajuda", "/help"),
  aba("perfil", "Seu perfil", false),
  aba("empresa", "Empresa"),
  aba("team", "Usuários"),
  aba("notifications", "Notificações", false),
  aba("funil", "Funil"),
  aba("capture", "Formulários"),
  aba("importacao", "Importação"),
  aba("pontuacao", "Pontuação"),
  aba("canais", "Canais"),
  aba("ia", "IA"),
  aba("agenda", "Agenda", false),
  aba("atendimento", "Respostas rápidas"),
  aba("email", "E-mail"),
  aba("automations", "Automações"),
  aba("campaigns", "Campanhas"),
  aba("library", "Biblioteca de modelos"),
  aba("integrations", "Integrações"),
  aba("api", "API"),
  aba("inicio", "Primeiros passos"),
];

/** A tela do id, ou null: o id que o modelo manda só vira rota passando por aqui. */
export function telaPorId(id: unknown): TelaDoApp | null {
  if (typeof id !== "string") return null;
  return TELAS_DO_APP.find((t) => t.id === id) ?? null;
}

/** A frase da resposta, e a de reserva quando o modelo não escreve nada. */
export function respostaDeAbrirTela(tela: Pick<TelaDoApp, "rotulo">): string {
  return `Abri ${tela.rotulo}.`;
}

/** A frase de quando a pessoa já está na tela pedida (e a de reserva). */
export function respostaDeJaEsta(tela: Pick<TelaDoApp, "rotulo">): string {
  return `Você já está em ${tela.rotulo}.`;
}

/** O erro do id fora do catálogo: o modelo tenta de novo com um id da lista. */
export const TELA_DESCONHECIDA =
  "Essa tela não existe. Chame abrir_tela de novo com um id da lista. Se nenhuma servir, diga à pessoa que não achou a tela.";

/** O erro da tela só de administrador pedida por membro: a mesma regra das instruções. */
export function soAdministrador(tela: Pick<TelaDoApp, "rotulo">): string {
  return `${tela.rotulo} é uma tela só de administrador. Diga isso à pessoa e sugira pedir a um administrador.`;
}

const semBuscaNemAncora = (caminho: string) => caminho.split(/[?#]/)[0];
// A mesma do roteiro.ts: "/" sozinho fica "/".
const semBarraNoFim = (caminho: string) => (caminho.length > 1 ? caminho.replace(/\/+$/, "") || "/" : caminho);

const DENTRO_DAS_CONFIGURACOES = /^\/settings(\/|$)/;

/**
 * A pessoa abre o caminho: a Ajuda, as telas e as respostas do assistente não mostram ao
 * membro um link que acaba em "Acesso restrito". Em Configurações vale a marca do item, e o
 * endereço fora do catálogo conta como de administrador; o resto do app é de todos.
 */
export function podeAbrirCaminho(caminho: string, ehAdmin: boolean): boolean {
  const base = semBarraNoFim(semBuscaNemAncora(caminho));
  if (ehAdmin || !DENTRO_DAS_CONFIGURACOES.test(base)) return true;
  const tela = TELAS_DO_APP.find((t) => t.caminho === base);
  return !!tela && !tela.soAdmin;
}

/** O texto em markdown sem os links de tela só de administrador (o nome da tela fica). */
export function semLinksDeAdministrador(texto: string): string {
  return texto.replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, (inteiro, rotulo: string, destino: string) =>
    podeAbrirCaminho(destino, false) ? inteiro : rotulo);
}

/**
 * A pessoa já está na tela. O app usa esta mesma função no passo `ir` marcado
 * `exato` (roteiro.ts), para o servidor e o cursor concordarem.
 *
 * Contrato: tira busca, âncora e a barra do fim dos dois lados; está quando o caminho
 * atual é exatamente o da tela. A tela de detalhe /deals/<id> não é a lista /deals, e a
 * página de um item de Configurações (/settings/ia) não é a entrada (/settings), que é
 * uma página própria, com um cartão por item. Sem tela atual, false.
 */
export function naTela(telaAtual: string | null, tela: Pick<TelaDoApp, "caminho">): boolean {
  if (typeof telaAtual !== "string" || !telaAtual.startsWith("/")) return false;
  const alvo = semBarraNoFim(semBuscaNemAncora(tela.caminho));
  const atual = semBarraNoFim(semBuscaNemAncora(telaAtual));
  return atual === alvo;
}

/**
 * O que a ferramenta abrir_tela faz com o pedido do modelo.
 *
 * Contrato:
 * - id fora do catálogo: navegar e jaEsta null, e paraOModelo { erro } pedindo um id da lista;
 * - tela soAdmin e quem pede não é administrador: navegar e jaEsta null, e paraOModelo
 *   { erro } com a frase de só administrador;
 * - a pessoa já está na tela (naTela): navegar null, jaEsta = a tela, e paraOModelo
 *   { ok: true, jaEsta: rotulo, responda: respostaDeJaEsta };
 * - senão: navegar = a tela, jaEsta null, e paraOModelo { ok: true, abriu: rotulo,
 *   responda: respostaDeAbrirTela }.
 */
export function abrirTela(a: { tela: unknown; ehAdmin: boolean; telaAtual: string | null }): {
  navegar: TelaDoApp | null;
  jaEsta: TelaDoApp | null;
  paraOModelo: Record<string, unknown>;
} {
  const tela = telaPorId(a.tela);
  if (!tela) return { navegar: null, jaEsta: null, paraOModelo: { erro: TELA_DESCONHECIDA } };
  // O papel vem da sessão: o membro não abre tela de administrador nem pelo cursor.
  if (tela.soAdmin && !a.ehAdmin) {
    return { navegar: null, jaEsta: null, paraOModelo: { erro: soAdministrador(tela) } };
  }
  if (naTela(a.telaAtual, tela)) {
    return { navegar: null, jaEsta: tela, paraOModelo: { ok: true, jaEsta: tela.rotulo, responda: respostaDeJaEsta(tela) } };
  }
  return { navegar: tela, jaEsta: null, paraOModelo: { ok: true, abriu: tela.rotulo, responda: respostaDeAbrirTela(tela) } };
}
