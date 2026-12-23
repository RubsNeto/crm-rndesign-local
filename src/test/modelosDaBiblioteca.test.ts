import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CAMPOS_CONDICAO, COMPARACOES, STATUS_DO_GATILHO } from "@/components/settings/automacoes/regra";
import { errosDaAutomacao, temErro } from "@/components/settings/automacoes/validacao";
import { TRIGGERS, type AutomationAction, type AutomationCondition, type TriggerType } from "@/hooks/useAutomations";
import {
  aplicarContexto, lerConteudo, LIBRARY_CATEGORIES, LIBRARY_SUBCATEGORIES, type LibraryTemplate,
} from "@/hooks/useLibraryTemplates";
import { preencher, valoresDosRegistros } from "../../supabase/functions/_shared/textoComVariaveis.ts";

/**
 * Os modelos de fábrica da Biblioteca moram numa migration, e quem usa não vê o que tem dentro: as
 * quatro automações ficaram meses sem rodar, com gatilho e ação que o robô não conhece. Aqui cada
 * modelo passa pelo mesmo código que o abre, que o ativa e que o envia.
 */
const MIGRATIONS = resolve(__dirname, "../../supabase/migrations");
const sql = readdirSync(MIGRATIONS).sort().reverse()
  .map((nome) => readFileSync(resolve(MIGRATIONS, nome), "utf8"))
  .find((texto) => texto.includes("$modelos$"))!;
const modelos = JSON.parse(sql.split("$modelos$")[1]) as LibraryTemplate[];
const robo = readFileSync(resolve(__dirname, "../../supabase/functions/automation-dispatcher/index.ts"), "utf8");

const textos = (v: unknown): string[] =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(textos) : [];
/** Só o que a pessoa lê: os tipos e as condições de uma automação são valores do banco. */
const lidos = (m: LibraryTemplate) =>
  textos(m.category === "automation" ? (m.content as { actions: unknown }).actions : m.content)
    .filter((t) => t.includes(" "));

const PESSOA = { contact: { first_name: "Ana", last_name: "Lima", email: "ana@exemplo.com", phone: "11987654321" }, company: { name: "Loja da Ana" }, deal: { title: "Projeto" } };

describe("os modelos da Biblioteca", () => {
  it("são 17, com título próprio, e abrem na tela", () => {
    expect(modelos).toHaveLength(17);
    expect(new Set(modelos.map((m) => `${m.category}|${m.title}`)).size).toBe(17);
    for (const m of modelos) {
      expect(() => lerConteudo(m), m.title).not.toThrow();
      expect(LIBRARY_CATEGORIES.map((c) => c.value), m.title).toContain(m.category);
      expect(Object.keys(LIBRARY_SUBCATEGORIES), m.title).toContain(m.subcategory);
    }
  });

  it("nenhum traz campo por preencher, travessão ou palavra que a tela não usa", () => {
    for (const m of modelos) {
      for (const texto of [m.title, m.description, ...(m.tags ?? []), ...lidos(m)]) {
        expect(texto, m.title).not.toMatch(/[[\]—–]|\b(deal|pipeline|email|template)s?\b/i);
      }
    }
  });

  it("só citam variáveis que o envio preenche: as outras somem e deixam a frase sem fim", () => {
    const valores = valoresDosRegistros(PESSOA);
    for (const m of modelos) {
      for (const texto of lidos(m)) {
        const ativado = aplicarContexto(texto, { company: "Padaria Sol" });
        for (const [, chave] of ativado.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)) expect(valores[chave], `${m.title}: ${chave}`).toBeTruthy();
      }
    }
  });

  it("quem não tem nome no cadastro também recebe um texto inteiro", () => {
    for (const m of modelos) {
      for (const texto of lidos(m)) {
        const enviado = preencher(aplicarContexto(texto, { company: "Padaria Sol" }), valoresDosRegistros({ contact: null }));
        expect(enviado, m.title).not.toMatch(/\{\{|^[,.;:!?]| {2}| [,.;:!?]/m);
      }
    }
  });

  it("todo e-mail leva a assinatura da empresa", () => {
    const corpos = modelos.filter((m) => m.category.startsWith("email_")).flatMap(lidos).filter((t) => t.includes("\n"));
    expect(corpos).toHaveLength(3 + 5 + 3 + 3 + 3);
    for (const corpo of corpos) expect(corpo.endsWith("\n\nUm abraço,\n{{company}}"), corpo).toBe(true);
  });

  it("o follow-up dura o que o texto promete", () => {
    const dias = Object.fromEntries(modelos.filter((m) => m.category === "followup").map((m) => {
      const { steps } = m.content as { steps: { delay_hours: number }[] };
      return [m.title, Math.round(steps.reduce((soma, p) => soma + p.delay_hours, 0) / 24)];
    }));
    expect(dias).toEqual({
      "Follow-up padrão: 3 tentativas": 7,
      "Follow-up persistente: 5 tentativas": 14,
      "Follow-up pós-venda: primeiro mês": 30,
    });
  });

  it("toda automação tem gatilho, condição e ação que o robô executa", () => {
    const automacoes = modelos.filter((m) => m.category === "automation");
    expect(automacoes).toHaveLength(5);
    for (const m of automacoes) {
      const { trigger, conditions, actions } = m.content as unknown as {
        trigger: { type: TriggerType }; conditions: AutomationCondition[]; actions: AutomationAction[];
      };
      expect(TRIGGERS.map((t) => t.value), m.title).toContain(trigger.type);
      expect(temErro(errosDaAutomacao(m.title, actions)), m.title).toBe(false);
      for (const a of actions) {
        expect(robo, `${m.title}: ${a.type}`).toContain(`case "${a.type}":`);
        // Com prazo, a tarefa aparece no "Seu dia" de quem responde.
        if (a.type === "create_activity") expect(a.params.due_days, m.title).toMatch(/^\d+$/);
      }
      for (const c of conditions) {
        expect(CAMPOS_CONDICAO.map((x) => x.value), m.title).toContain(c.field);
        expect(COMPARACOES.map((x) => x.value), m.title).toContain(c.op);
        if (c.field === "status") expect(STATUS_DO_GATILHO[trigger.type]?.map((x) => x.value), m.title).toContain(c.value);
      }
    }
  });
});
