// As migrations da equipe (20261221200000 a 20261221202000): a base corrigida, as
// listas que conferem a empresa uma vez por consulta, a carteira de cada vendedor,
// os convites e a saída de alguém. O comportamento, com sessões de verdade, é provado
// no banco local (_interno/banco/provas); aqui o que não pode sumir do texto.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const PASTA = resolve(__dirname, "../../supabase/migrations");
const semComentarios = (sql: string) => sql.replace(/--[^\n]*/g, "");
const ler = (nome: string) => semComentarios(readFileSync(resolve(PASTA, nome), "utf8"));

const base = ler("20261221200000_correcoes_da_base.sql");
const listas = ler("20261221200500_listas_rapidas.sql");
const carteira = ler("20261221201000_carteira_da_equipe.sql");
const convites = ler("20261221202000_convites_e_saida_da_equipe.sql");

/** O corpo de uma função da migration. */
function funcao(sql: string, nome: string): string {
  const inicio = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${nome}(`);
  expect(inicio, nome).toBeGreaterThanOrEqual(0);
  const abre = sql.indexOf("AS $", inicio);
  const marca = sql.slice(abre + 3).match(/^\$\w*\$/)![0];
  return sql.slice(inicio, sql.indexOf(`${marca};`, abre + 3 + marca.length) + marca.length + 1);
}

/** As tabelas da política `carteira`, com a regra de cada uma. */
const TABELAS_DA_CARTEIRA = (() => {
  const trecho = carteira.slice(carteira.indexOf("('contacts',"), carteira.indexOf(") AS t(tabela, regra)"));
  return new Set([...trecho.matchAll(/^\s*\('(\w+)',/gm)].map((m) => m[1]));
})();

describe("migration: correções da base", () => {
  it("negócio importado já ganho fica com a data dele, não com a de hoje", () => {
    const f = funcao(base, "tg_deal_closed_at");
    expect(f).toContain("NEW.closed_at := COALESCE(NEW.closed_at, NEW.created_at, now());");
    expect(f).toContain("CASE WHEN NEW.closed_at IS DISTINCT FROM OLD.closed_at THEN COALESCE(NEW.closed_at, now()) ELSE now() END");
  });

  it("quem cria o próprio perfil nasce pendente, sem empresa, função nem gerente", () => {
    const p = base.slice(base.indexOf('CREATE POLICY "Users insert own pending profile"'));
    const politica = p.slice(0, p.indexOf(";"));
    for (const c of ["auth.uid() = id", "is_approved = false", "org_id IS NULL", "crm_role IS NULL", "manager_id IS NULL"]) {
      expect(politica).toContain(c);
    }
    expect(base).toContain('DROP POLICY IF EXISTS "Service inserts profiles" ON public.profiles;');
  });

  it("só o administrador muda função, gerente e canais de alguém", () => {
    const f = funcao(base, "prevent_profile_privilege_escalation");
    for (const c of ["crm_role", "is_approved", "is_active", "org_id", "manager_id", "assigned_channels"]) {
      expect(f).toContain(`NEW.${c} IS DISTINCT FROM OLD.${c}`);
    }
  });

  it("a equipe vê os colegas da própria empresa", () => {
    expect(base).toMatch(/CREATE POLICY "Equipe ve os colegas" ON public\.profiles\s+FOR SELECT TO authenticated\s+USING \(org_id = \(SELECT public\.current_org_id\(\)\)\);/);
  });
});

describe("migration: listas rápidas", () => {
  it("troca as duas chamadas que rodavam em cada linha", () => {
    expect(listas).toContain("'(\\1 = (SELECT public.current_org_id()))'");
    expect(listas).toContain("'(SELECT public.has_role(auth.uid(), ''admin''::public.app_role))'");
  });

  it("nenhuma política nova volta a conferir a empresa linha por linha", () => {
    const depois = readdirSync(PASTA).filter((n) => n.endsWith(".sql") && n > "20261221200500_listas_rapidas.sql");
    expect(depois.length).toBeGreaterThan(0);
    for (const nome of depois) {
      for (const [politica] of ler(nome).matchAll(/CREATE POLICY [^;]*;/gi)) {
        expect(politica, nome).not.toMatch(/user_belongs_to_org\(/);
        expect(politica.replace(/\(SELECT public\.has_role\(/g, ""), nome).not.toMatch(/has_role\(/);
      }
    }
  });
});

describe("migration: carteira da equipe", () => {
  it("toda tabela ligada a contato, negócio ou conversa tem a trava da carteira", () => {
    const tipos = readFileSync(resolve(__dirname, "../integrations/supabase/types.ts"), "utf8");
    const tabelas = tipos.slice(tipos.indexOf("    Tables: {"), tipos.indexOf("    Views: {"));
    const ligadas = [...tabelas.matchAll(/^ {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/gm)]
      .filter(([, , colunas]) => /^ {10}(contact_id|deal_id|conversation_id)\??:/m.test(colunas))
      .map(([, nome]) => nome);
    expect(ligadas.length).toBeGreaterThan(15);
    // Não guardam dado de cliente que a tela leia: a política da empresa já não as entrega a ninguém ou são do admin.
    const foraDaCarteira = new Set<string>([]);
    expect(ligadas.filter((t) => !TABELAS_DA_CARTEIRA.has(t) && !foraDaCarteira.has(t))).toEqual([]);
  });

  it("a trava soma com a política da empresa e solta quem vê tudo", () => {
    expect(carteira).toContain("AS RESTRICTIVE FOR ALL TO authenticated '");
    expect(carteira).toContain("'USING ((SELECT public.ve_a_empresa_toda()) OR %s)'");
  });

  it("administrador e diretor veem tudo; o gerente vê a fila; o vendedor, conforme a regra da equipe", () => {
    const toda = funcao(carteira, "ve_a_empresa_toda");
    expect(toda).toContain("p.crm_role = 'diretor'");
    expect(toda).toContain("o.carteira_dos_vendedores = 'todos'");
    expect(toda).toContain("public.has_role(p.id, 'admin'::public.app_role)");
    expect(funcao(carteira, "ve_sem_responsavel")).toContain("p.crm_role = 'gerente' OR o.distribuicao_leads = 'fila'");
    expect(funcao(carteira, "equipe_que_vejo")).toContain("eu.crm_role = 'gerente' AND p.manager_id = eu.id");
  });

  it("ligar um registro ao cliente de outra pessoa é recusado pela política de quem grava", () => {
    const f = funcao(carteira, "conferir_vinculos_da_carteira");
    expect(f).not.toContain("SECURITY DEFINER");
    expect(f).toContain("Esse contato está com outra pessoa da equipe.");
  });

  it("importação, sincronização e demonstração não entram no rodízio", () => {
    const f = funcao(carteira, "definir_responsavel_do_contato");
    for (const c of ["NEW.is_demo", "NEW.import_id IS NOT NULL", "NEW.source = 'sincronizacao'", "public.escrita_da_sincronizacao()"]) {
      expect(f).toContain(c);
    }
  });

  it("distribuir uma conversa nunca derruba a mensagem do cliente", () => {
    expect(funcao(carteira, "distribuir_conversa_que_chegou")).toMatch(/EXCEPTION WHEN OTHERS THEN\s+RAISE WARNING/);
  });

  it("passar a carteira inteira é só do servidor", () => {
    const doServidor = carteira.slice(carteira.indexOf("'public.proximo_do_rodizio(uuid, text)', 'public.repassar_carteira(uuid, uuid, uuid)'"));
    expect(doServidor).toContain("REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated");
  });
});

describe("migration: convites e saída da equipe", () => {
  it("o convite só o servidor escreve; o administrador só lê os da empresa dele", () => {
    expect(convites).toContain("REVOKE ALL ON public.convites FROM PUBLIC, anon, authenticated;");
    expect(convites).toContain("GRANT SELECT ON public.convites TO authenticated;");
    expect(convites).not.toMatch(/GRANT (?!SELECT)\w+[^;]* ON public\.convites TO authenticated/);
    expect(convites).toMatch(/CREATE POLICY convites_admin_le[\s\S]*?FOR SELECT TO authenticated[\s\S]*?'admin'::public\.app_role/);
  });

  it("entra quem tem o link e cadastra o e-mail convidado, dentro do prazo", () => {
    const f = funcao(convites, "aceitar_convite");
    for (const c of [
      "c.aceito_em IS NULL", "c.cancelado_em IS NULL", "c.expira_em > now()", "c.email = lower(btrim(p_email))",
      "IF NOT FOUND OR NOT v_perfil.is_active THEN",
    ]) {
      expect(f).toContain(c);
    }
  });

  it("a aprovação confere o convite pelo e-mail do Auth, não pelo do perfil (que a pessoa muda)", () => {
    const f = funcao(convites, "aprovar_pessoa");
    expect(f).toContain("c.email = lower(btrim(p_email))");
    expect(f).not.toMatch(/RETURNING email|v_email/);
  });

  it("sem a chave de restrição, o cadastro não é barrado; e o convidado de outro domínio entra", () => {
    const f = funcao(convites, "check_email_domain");
    expect(f).toContain("IF NOT COALESCE(_restrict, false) THEN RETURN NEW; END IF;");
    expect(f.indexOf("FROM public.convites")).toBeLessThan(f.indexOf("RAISE EXCEPTION"));
  });

  it("nenhuma função daqui é chamada pela tela", () => {
    const criadas = [...convites.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(/g)].map((m) => m[1]);
    expect(criadas.length).toBeGreaterThan(5);
    const fim = convites.slice(convites.indexOf("FOREACH f IN ARRAY ARRAY["));
    for (const nome of criadas) expect(fim, nome).toContain(`'public.${nome}(`);
    expect(fim).toContain("REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated");
  });
});
