// O que o CRM entrega ao My Dashboard, coluna por coluna. Só sai o que está escrito aqui, e nunca
// telefone, e-mail, documento, endereço, texto de conversa, anotação ou chave. Texto em que a equipe
// escreve à mão passa por maskPhones, porque às vezes o título é o telefone do cliente. O nome da
// campanha e o do anúncio saem como vieram: uma data no nome ("2026-12-22 Fachadas") viraria telefone,
// e é por eles que o painel cruza a venda com o anúncio.
//
// Trocou o valor de uma coluna sem trocar o nome dela? Suba a `revision` do conjunto: o My Dashboard
// relê tudo e o valor antigo some de lá. Renomear coluna quebra os painéis de quem já usa.
import { rotuloDaOrigem } from "../_shared/origens.ts";
import { type ColumnType, type DatasetDef, maskPhones, nameOf, type Row, type Solution } from "./feed-core.ts";

export const SOLUCAO: Solution = { id: "flow-crm", name: "Flow CRM" };

/** Onde está o nome de cada id. A busca é só pelos ids da página. */
export interface Apoio {
  tabela: string;
  colunas: string;
  nome: (linha: Row) => unknown;
}
export const APOIOS: Record<string, Apoio> = {
  pessoas: { tabela: "profiles", colunas: "id, full_name", nome: (p) => p.full_name },
  etapas: { tabela: "pipeline_stages", colunas: "id, name", nome: (e) => e.name },
  funis: { tabela: "pipeline_stages", colunas: "id, funil:pipelines(name)", nome: (e) => (e.funil as Row | null)?.name },
  motivos_perda: { tabela: "loss_reasons", colunas: "id, label", nome: (m) => m.label },
  empresas: { tabela: "companies", colunas: "id, name", nome: (e) => e.name },
  contas: { tabela: "channel_accounts", colunas: "id, label", nome: (c) => c.label },
};

export interface Conjunto extends DatasetDef {
  /** A tabela marca os dados de exemplo com is_demo, e eles não entram no painel. */
  comExemplos?: true;
}

const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v));
/** O valor guardado em inglês sai com a palavra que a pessoa lê no gráfico. */
const nas = (palavras: Record<string, string>, v: unknown) => (typeof v === "string" ? palavras[v] ?? v : null);
const origem = (v: unknown) => (typeof v === "string" && v.trim() ? maskPhones(rotuloDaOrigem(v)) : null);
/** O dia da previsão vai ao meio-dia de Brasília: lido sozinho, ele viraria a véspera. */
const dia = (v: unknown) => (v ? `${v}T12:00:00-03:00` : null);
const colunas = (tipos: Record<string, ColumnType>) => Object.entries(tipos).map(([name, type]) => ({ name, type }));

const NEGOCIO = { open: "aberto", won: "ganho", lost: "perdido" };
const CONTATO = { lead: "lead", prospect: "prospect", customer: "cliente", churned: "perdido" };
const CONVERSA = { ai_active: "com a IA", human_takeover: "com a equipe", closed: "encerrada" };
const PROVEDOR = { evolution: "Evolution", meta_official: "Meta", zernio: "Zernio" };
const REUNIAO = { scheduled: "marcada", confirmed: "confirmada", completed: "realizada", no_show: "não compareceu", cancelled: "cancelada" };
const QUEM_MARCOU = { ia: "IA", manual: "equipe", calcom: "Cal.com" };
const ATIVIDADE = { call: "ligação", email: "e-mail", meeting: "reunião", note: "nota", task: "tarefa", stage_change: "mudança de etapa" };
const DIRECAO = { inbound: "recebida", outbound: "feita" };
const LIGACAO = {
  queued: "na fila", ringing: "chamando", in_progress: "em ligação", completed: "concluída", busy: "ocupado", failed: "falhou",
  no_answer: "não atendeu", canceled: "cancelada",
};
const FINALIDADE = { sales: "venda", reminder: "lembrete", no_show: "falta à reunião", campaign: "campanha", inbound: "recebida" };

export const CONJUNTOS: Conjunto[] = [
  {
    id: "negocios",
    label: "Negócios",
    description: "Oportunidades: valor, funil, etapa, resultado, responsável e a campanha de onde o cliente veio.",
    table: "deals",
    cursor: "updated_at",
    select:
      "id, org_id, title, value, currency, status, probability, ai_close_probability, stage_id, loss_reason_id, owner_id, company_id, close_date, closed_at, created_at, updated_at, contato:contacts(source), campanha:custom_fields->>utm_campaign, anuncio:custom_fields->>utm_content",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { funis: "stage_id", etapas: "stage_id", motivos_perda: "loss_reason_id", pessoas: "owner_id", empresas: "company_id" },
    revision: 1,
    columns: colunas({
      id: "text", titulo: "text", valor: "currency", moeda: "text", funil: "text", etapa: "text", status: "text", probabilidade: "number",
      probabilidade_ia: "number", motivo_perda: "text", responsavel: "text", empresa: "text", origem: "text", campanha: "text", anuncio: "text",
      data_prevista: "date", fechado_em: "date", criado_em: "date", atualizado_em: "date",
    }),
    map: (n, l) => ({
      id: n.id,
      titulo: maskPhones(n.title),
      valor: numero(n.value),
      moeda: n.currency,
      funil: nameOf(l.funis, n.stage_id),
      etapa: nameOf(l.etapas, n.stage_id),
      status: nas(NEGOCIO, n.status),
      probabilidade: numero(n.probability),
      probabilidade_ia: numero(n.ai_close_probability),
      motivo_perda: nameOf(l.motivos_perda, n.loss_reason_id),
      responsavel: nameOf(l.pessoas, n.owner_id),
      empresa: maskPhones(nameOf(l.empresas, n.company_id)),
      origem: origem((n.contato as Row | null)?.source),
      campanha: n.campanha,
      anuncio: n.anuncio,
      data_prevista: dia(n.close_date),
      fechado_em: n.closed_at,
      criado_em: n.created_at,
      atualizado_em: n.updated_at,
    }),
  },
  {
    id: "contatos",
    label: "Contatos",
    description: "Leads e clientes: status, pontuação, origem, campanha e responsável, sem nome nem contato. Quem foi juntado a outro cadastro fica inativo.",
    table: "contacts",
    cursor: "updated_at",
    select:
      "id, org_id, status, lead_score, source, title, owner_id, company_id, is_active, created_at, updated_at, campanha:custom_fields->>utm_campaign, anuncio:custom_fields->>utm_content",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { pessoas: "owner_id", empresas: "company_id" },
    revision: 1,
    columns: colunas({
      id: "text", status: "text", pontuacao: "number", origem: "text", campanha: "text", anuncio: "text", cargo: "text", responsavel: "text",
      empresa: "text", ativo: "boolean", criado_em: "date", atualizado_em: "date",
    }),
    map: (c, l) => ({
      id: c.id,
      status: nas(CONTATO, c.status),
      pontuacao: numero(c.lead_score),
      origem: origem(c.source),
      campanha: c.campanha,
      anuncio: c.anuncio,
      cargo: maskPhones(c.title),
      responsavel: nameOf(l.pessoas, c.owner_id),
      empresa: maskPhones(nameOf(l.empresas, c.company_id)),
      ativo: c.is_active,
      criado_em: c.created_at,
      atualizado_em: c.updated_at,
    }),
  },
  {
    id: "empresas",
    label: "Empresas",
    description: "Empresas cadastradas: setor, porte e responsável.",
    table: "companies",
    cursor: "updated_at",
    select: "id, org_id, name, industry, size, owner_id, created_at, updated_at",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { pessoas: "owner_id" },
    revision: 1,
    columns: colunas({ id: "text", nome: "text", setor: "text", porte: "text", responsavel: "text", criado_em: "date", atualizado_em: "date" }),
    map: (e, l) => ({
      id: e.id,
      nome: maskPhones(e.name),
      setor: maskPhones(e.industry),
      porte: e.size,
      responsavel: nameOf(l.pessoas, e.owner_id),
      criado_em: e.created_at,
      atualizado_em: e.updated_at,
    }),
  },
  {
    id: "atividades",
    label: "Atividades",
    description: "Ligações, e-mails, reuniões, tarefas e mudanças de etapa, sem o texto.",
    table: "activities",
    cursor: "updated_at",
    select: "id, org_id, type, user_id, due_date, completed_at, created_at, updated_at",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { pessoas: "user_id" },
    revision: 1,
    columns: colunas({ id: "text", tipo: "text", responsavel: "text", prazo: "date", concluida_em: "date", criado_em: "date", atualizado_em: "date" }),
    map: (a, l) => ({
      id: a.id,
      tipo: nas(ATIVIDADE, a.type),
      responsavel: nameOf(l.pessoas, a.user_id),
      prazo: a.due_date,
      concluida_em: a.completed_at,
      criado_em: a.created_at,
      atualizado_em: a.updated_at,
    }),
  },
  {
    id: "conversas",
    label: "Conversas",
    description: "Atendimentos por canal: quem atende, tempo até a primeira resposta e fora do prazo, sem as mensagens.",
    table: "conversations",
    cursor: "updated_at",
    select:
      "id, org_id, status, channel, provider, channel_account_id, assigned_to, unread_count, last_message_at, first_response_at, first_response_minutes, sla_breached, resolved_at, created_at, updated_at",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { contas: "channel_account_id", pessoas: "assigned_to" },
    revision: 1,
    columns: colunas({
      id: "text", status: "text", canal: "text", provedor: "text", conta: "text", atendente: "text", nao_lidas: "number", ultima_mensagem_em: "date",
      primeira_resposta_em: "date", minutos_primeira_resposta: "number", fora_do_prazo: "boolean", encerrada_em: "date", criado_em: "date", atualizado_em: "date",
    }),
    map: (c, l) => ({
      id: c.id,
      status: nas(CONVERSA, c.status),
      canal: origem(c.channel),
      provedor: nas(PROVEDOR, c.provider),
      conta: maskPhones(nameOf(l.contas, c.channel_account_id)),
      atendente: nameOf(l.pessoas, c.assigned_to),
      nao_lidas: numero(c.unread_count),
      ultima_mensagem_em: c.last_message_at,
      primeira_resposta_em: c.first_response_at,
      minutos_primeira_resposta: numero(c.first_response_minutes),
      fora_do_prazo: c.sla_breached,
      encerrada_em: c.resolved_at,
      criado_em: c.created_at,
      atualizado_em: c.updated_at,
    }),
  },
  {
    id: "agendamentos",
    label: "Reuniões",
    description: "Reuniões da agenda: situação, quem marcou, horário, responsável e comparecimento.",
    table: "appointments",
    cursor: "updated_at",
    select: "id, org_id, status, source, starts_at, ends_at, owner_id, confirmed_at, no_show_marked_at, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "owner_id" },
    revision: 1,
    columns: colunas({
      id: "text", status: "text", marcada_por: "text", inicio: "date", fim: "date", responsavel: "text", confirmada_em: "date", nao_compareceu_em: "date",
      criado_em: "date", atualizado_em: "date",
    }),
    map: (r, l) => ({
      id: r.id,
      status: nas(REUNIAO, r.status),
      marcada_por: nas(QUEM_MARCOU, r.source),
      inicio: r.starts_at,
      fim: r.ends_at,
      responsavel: nameOf(l.pessoas, r.owner_id),
      confirmada_em: r.confirmed_at,
      nao_compareceu_em: r.no_show_marked_at,
      criado_em: r.created_at,
      atualizado_em: r.updated_at,
    }),
  },
  {
    id: "ligacoes",
    label: "Ligações",
    description: "Ligações por voz: direção, situação, finalidade e duração, sem gravação nem transcrição.",
    table: "calls",
    cursor: "updated_at",
    select: "id, org_id, direction, status, purpose, started_at, ended_at, duration_seconds, created_by, created_at, updated_at",
    tenantColumn: "org_id",
    lookups: { pessoas: "created_by" },
    revision: 1,
    columns: colunas({
      id: "text", direcao: "text", status: "text", finalidade: "text", inicio: "date", fim: "date", duracao_segundos: "number", criada_por: "text",
      criado_em: "date", atualizado_em: "date",
    }),
    map: (c, l) => ({
      id: c.id,
      direcao: nas(DIRECAO, c.direction),
      status: nas(LIGACAO, c.status),
      finalidade: nas(FINALIDADE, c.purpose),
      inicio: c.started_at,
      fim: c.ended_at,
      duracao_segundos: numero(c.duration_seconds),
      criada_por: nameOf(l.pessoas, c.created_by),
      criado_em: c.created_at,
      atualizado_em: c.updated_at,
    }),
  },
  {
    id: "satisfacao",
    label: "Satisfação",
    description: "As notas da pesquisa de atendimento, por canal e por atendente, sem o comentário.",
    table: "nps_responses",
    // Quem ainda não respondeu não tem data de resposta, e fica de fora.
    cursor: "responded_at",
    select: "id, org_id, score, channel, agent_id, sent_at, responded_at",
    tenantColumn: "org_id",
    comExemplos: true,
    lookups: { pessoas: "agent_id" },
    revision: 1,
    columns: colunas({ id: "text", nota: "number", canal: "text", atendente: "text", enviada_em: "date", criado_em: "date" }),
    map: (r, l) => ({
      id: r.id,
      nota: numero(r.score),
      canal: origem(r.channel),
      atendente: nameOf(l.pessoas, r.agent_id),
      enviada_em: r.sent_at,
      criado_em: r.responded_at,
    }),
  },
];

/** Apoio citado num conjunto e não declarado: a function não sobe pela metade. */
export const APOIOS_QUE_FALTAM = CONJUNTOS.flatMap((c) =>
  Object.keys(c.lookups ?? {}).filter((chave) => !APOIOS[chave]).map((chave) => `conjunto "${c.id}": falta o apoio "${chave}".`));
