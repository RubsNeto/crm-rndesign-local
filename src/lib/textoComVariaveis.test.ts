// Os textos que o CRM manda sozinho (_shared/textoComVariaveis.ts): agendada, follow-up,
// campanha, pesquisa, reunião, e-mail e automação.
import { describe, expect, it } from "vitest";
import { textoEmHtml } from "../../supabase/functions/_shared/html";
import { preencher, valoresDaPessoa, valoresDosRegistros } from "../../supabase/functions/_shared/textoComVariaveis";

const ANA = { first_name: "Ana", last_name: "Souza", email: "ana@exemplo.com", telefone: "11987654321", empresa: "Acme" };

describe("valoresDaPessoa", () => {
  it("os dois jeitos de escrever valem em qualquer texto", () => {
    const v = valoresDaPessoa(ANA);
    expect(preencher("{{nome}} {{sobrenome}} | {{contact.first_name}} {{contact.last_name}}", v)).toBe("Ana Souza | Ana Souza");
    expect(preencher("{{nome_completo}} | {{contact.name}}", v)).toBe("Ana Souza | Ana Souza");
    expect(preencher("{{empresa}} | {{company.name}} | {{contact.company_name}}", v)).toBe("Acme | Acme | Acme");
    expect(preencher("{{email}} {{telefone}} | {{contact.email}} {{contact.phone}}", v)).toBe("ana@exemplo.com 11987654321 | ana@exemplo.com 11987654321");
  });
  it("sem sobrenome, o nome completo não fica com espaço sobrando", () => {
    expect(valoresDaPessoa({ first_name: " Ana ", last_name: null }).nome_completo).toBe("Ana");
  });
  it("quem chegou sem nome não é chamado pelo telefone nem de \"Sem nome\"", () => {
    const texto = "Oi {{nome}}, tudo bem? | Oi {{contact.first_name}}! | {{contact.name}}";
    for (const first_name of ["5511987654321", "(11) 98765-4321", "Sem nome"]) {
      expect(preencher(texto, valoresDaPessoa({ first_name }))).toBe("Oi, tudo bem? | Oi! |");
      expect(preencher(texto, valoresDosRegistros({ contact: { first_name } }))).toBe("Oi, tudo bem? | Oi! |");
    }
  });
  it("o que vem a mais entra junto", () => {
    expect(preencher("{{nome}}, aqui é {{agente}}", valoresDaPessoa(ANA, { agente: "Bia" }))).toBe("Ana, aqui é Bia");
  });
});

describe("preencher", () => {
  it("aceita espaços dentro das chaves", () => {
    expect(preencher("Oi {{  contact.first_name  }}", valoresDaPessoa(ANA))).toBe("Oi Ana");
  });
  // Quem recebe não pode notar que faltou um dado no cadastro.
  it.each([
    ["Oi {{nome}}, tudo bem?", "Oi, tudo bem?"],
    ["Oi {{nome}}!", "Oi!"],
    ["{{nome}}, seu pedido chegou", "seu pedido chegou"],
    ["Linha 1\n{{nome}}, linha 2", "Linha 1\nlinha 2"],
    ["<p>{{nome}}, seu pedido chegou</p>", "<p>seu pedido chegou</p>"],
    ["Da {{empresa}} para {{nome}}", "Da para"],
    ["{{campo.que_nao_existe}}Oi", "Oi"],
  ])("sem o dado, %j vira %j", (texto, esperado) => {
    expect(preencher(texto, valoresDaPessoa({}))).toBe(esperado);
  });
  it("dado só com espaços conta como vazio", () => {
    expect(preencher("Oi {{nome}}!", { nome: "   " })).toBe("Oi!");
  });
});

describe("num e-mail em HTML (achado S1)", () => {
  const NOME = `<img src=x onerror="alert('x')">`;
  const ESCAPADO = "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;";

  it("o valor sai escapado no corpo e intacto no assunto", () => {
    const v = valoresDosRegistros({ contact: { first_name: NOME }, company: { name: "A & B" } });
    expect(preencher("<p>Oi {{contact.first_name}} da {{company.name}}</p>", v, { html: true })).toBe(`<p>Oi ${ESCAPADO} da A &amp; B</p>`);
    expect(preencher("Oi {{contact.first_name}} da {{company.name}}", v)).toBe(`Oi ${NOME} da A & B`);
  });
  it("o & de um link também", () => {
    const v = { title: "Novo lead", link: "https://app.exemplo.com/deals/1?a=1&b=2" };
    expect(preencher('<a href="{{link}}">{{title}}</a>', v, { html: true })).toBe('<a href="https://app.exemplo.com/deals/1?a=1&amp;b=2">Novo lead</a>');
  });
  it("texto puro vira HTML escapado, com as quebras de linha", () => {
    expect(textoEmHtml(`Olá ${NOME}\nSua reunião`)).toBe(`<p>Olá ${ESCAPADO}<br>Sua reunião</p>`);
  });
});

describe("valoresDosRegistros", () => {
  const registros = {
    contact: { first_name: "Ana", title: "Diretora", phone: "1133334444", whatsapp_phone: "5511987654321", custom_fields: { a: 1 } },
    company: { name: "Acme" },
    deal: { title: "Plano anual", value: 1500, notes: null },
  };
  it("qualquer campo simples do contato, da empresa e do negócio", () => {
    expect(preencher("{{contact.title}} | {{deal.title}} | {{deal.value}}", valoresDosRegistros(registros))).toBe("Diretora | Plano anual | 1500");
  });
  it("vazio, lista e registro que não existe somem", () => {
    const v = valoresDosRegistros({ contact: registros.contact, deal: null });
    expect(preencher("[{{contact.custom_fields}}][{{deal.title}}][{{deal.notes}}]", v)).toBe("[][][]");
  });
  it("o telefone é o do WhatsApp, quando há", () => {
    expect(valoresDosRegistros(registros).telefone).toBe("5511987654321");
    expect(valoresDosRegistros({ contact: { phone: "1133334444" } }).telefone).toBe("1133334444");
  });
});
