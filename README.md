# Flow CRM · Visual original

Demonstração local do CRM com a interface original da Viver de IA, dados fictícios e banco Supabase no Docker.

## Primeira execução

Instale o Git, o Node.js 22, o Bun, a CLI do Supabase e o Docker Desktop. Com o Docker em execução, abra o PowerShell e execute os comandos abaixo.

```powershell
git clone https://github.com/RubsNeto/crm-rndesign-local.git
Set-Location crm-rndesign-local
bun install --frozen-lockfile
Copy-Item -LiteralPath supabase/functions/.env.example -Destination supabase/functions/.env
docker network create --driver bridge --opt com.docker.network.bridge.host_binding_ipv4=127.0.0.1 rn-crm-local
npm run dev
```

Abra [o CRM local](http://127.0.0.1:5188/auth). Digite `admin` no usuário e na senha. Use essa senha apenas nesta demonstração. Mantenha o app e o banco acessíveis somente pelo computador local.

Nas próximas vezes, abra o Docker Desktop e execute `npm run dev` na pasta do projeto. A instalação usa as portas 5188, 57421 e 57422. Se já existir um projeto Supabase chamado `rn-crm-local` neste computador, ele poderá compartilhar o banco com esta cópia.

O banco de demonstração usa o projeto Supabase `rn-crm-local` no Docker. O cadastro público está desativado. Os dados são fictícios e independentes do CRM publicado. Mantenha as credenciais dos serviços reais fora desta cópia.

## Explorar as telas

- Em **Dashboard**, clique em um dos quatro indicadores para mudar o gráfico. Experimente o filtro de período.
- Em **Negócios**, arraste um cartão entre as etapas ou mude para **Lista**. O banco local guarda as alterações.
- Em **Contatos**, abra uma ficha para consultar o histórico e as ações disponíveis.
- Em **WhatsApp**, abra uma conversa de demonstração. O envio nela é simulado.
- Em **Configurações**, explore o funil, a equipe e as integrações. No celular, acesse pelo menu **Mais**.
- Para conhecer o aplicativo com o tour, clique em seu nome e escolha **Ver o tour de novo**.

## Como está organizado

| Pasta | O que tem |
|---|---|
| `src/components/via`, `src/styles/jornada.css` | componentes e estilos originais |
| `src/pages`, `src/components` | as telas |
| `src/hooks`, `src/lib` | os dados e as regras das telas |
| `supabase/functions` | o que roda no servidor: IA, canais, campanhas, integrações |
| `supabase/migrations` | a história do banco |
| `servidor`, `src/routes` | a página que abre o app |
| `e2e`, `src/test` | os testes |

React 18, TypeScript, TanStack Query, Tailwind e shadcn/ui, com Supabase. Para mudar o projeto, leia antes o [AGENTS.md](AGENTS.md).

## Guias técnicos

- [WEBHOOKS.md](WEBHOOKS.md): a API e os webhooks.
- [RECEITAS.md](RECEITAS.md): ligar o CRM a outro sistema.
