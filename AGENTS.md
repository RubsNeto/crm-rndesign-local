# Flow CRM

CRM de uma empresa por instalação: funil de vendas, contatos, conversas de WhatsApp com IA, agenda, e-mail, campanhas e metas. O app é React com React Router, dentro de uma casca do TanStack Start (`src/server.ts`, `src/client.tsx`, `src/router.tsx` e `src/routes/`). Banco, login e functions ficam no Supabase do próprio projeto.

## Antes do primeiro cadastro

O projeto já vem pronto para uso. Não atualize pacotes, não regrave arquivos e não crie nem apague nada por conta própria. Não peça chave de serviço nenhum: quem usa cadastra as dele depois, nas telas de Configurações. Mude o projeto só quando a pessoa pedir.

A primeira conta criada pelo formulário vira a administradora assim que confirma o e-mail. O próprio cadastro prepara o banco e liga as tarefas agendadas: não rode SQL para isso.

## Convenções do projeto

- **Banco:** toda mudança entra como migration nova, pela ferramenta de banco do Lovable. Não edite uma migration já aplicada nem o `src/integrations/supabase/types.ts`, que é gerado.
- **Antes de entregar:** `bun run test`, `bun run typecheck` e `bun run lint`.
- **RLS ligada em toda tabela nova**, com `org_id` e as mesmas regras das vizinhas. Contato, negócio, conversa e tarefa seguem ainda a carteira de cada pessoa da equipe.
- **Functions:** toda function entra por `servir` (`supabase/functions/_shared/distribuicao.ts`) e confere quem está chamando. Uma function não importa de outra: o que é comum mora em `_shared`.
- **Chaves de serviços** (WhatsApp, e-mail, IA, voz e outros sistemas) entram pelas telas de Configurações e ficam no cofre do banco. Nunca em arquivo nem em variável do projeto.
- **Não escrever o endereço do banco no código.** Ele vem do `.env`, que o Lovable gera para cada projeto. Não crie `.env.production` nem `.env.development`: eles ganham do `.env`.
- **Conferência da instalação:** mantenha a que existe no servidor (`servidor/`), nas functions (`servir`) e no banco. Não sirva apenas os arquivos estáticos.
- **Telas novas** entram nas rotas do `src/App.tsx`. Os arquivos de `src/routes/` só geram a casca.
- **Publicar antes de convidar a equipe.** Convites, formulários e os avisos do WhatsApp usam o endereço publicado, que o CRM guarda quando um administrador o abre pela primeira vez.
- **Visual e textos:** use os componentes de `src/components/via/` e os tokens de `src/styles/jornada.css`. Textos em português, em frases curtas.

## Guias técnicos

- [WEBHOOKS.md](WEBHOOKS.md): a API do CRM, os avisos que ele manda e os que ele recebe.
- [RECEITAS.md](RECEITAS.md) e [STUDIO_INTEGRACAO.md](STUDIO_INTEGRACAO.md): ligar o CRM a outro sistema sem escrever código.
- [docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md](docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md): o que o Gestor de Tráfego lê do CRM.
