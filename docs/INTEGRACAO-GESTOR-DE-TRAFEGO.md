# Flow CRM e Gestor de Tráfego

O CRM é o dono do contato, do funil, do negócio e da campanha que trouxe o cliente. O Gestor não tem CRM: ele recebe os negócios para mostrar quais campanhas viraram venda. O código dele cita este arquivo (`_shared/integracoes/adaptadores.ts` e `resultados.ts`, no repositório do Gestor). Mudou um lado, confira o outro.

## Do CRM para o Gestor

O Gestor é um destino comum dos webhooks (WEBHOOKS.md), criado em Configurações > Integrações, no card com o nome da marca (`SolucoesDaMarca.tsx`).

- **Endereço:** `https://<projeto do Gestor>/functions/v1/integracoes-entrada/<token>`. A tela reconhece por esse caminho (`src/lib/gestorDeTrafego.ts`).
- **Eventos:** `deal.created`, `deal.stage_changed`, `deal.won`, `deal.lost` e `deal.updated`. Os outros ele responde 200 e ignora, inclusive o `ping` do Testar.
- **Assinatura:** a do contrato, com o segredo do destino, que a pessoa cola no Gestor.

O que ele lê de cada evento:

| Campo | Uso |
|---|---|
| `deal.id` | a venda é uma só por negócio; o evento seguinte troca a situação guardada |
| `deal.status`, `deal.value`, `deal.currency` | aberta, ganha ou perdida, e quanto |
| `deal.close_date` | o dia da venda. Por isso, num negócio ganho, ele é o dia do ganho, e não a previsão |
| `deal.pipeline.id` | de qual cliente do Gestor é a venda, pelos Vínculos dele. Sem o vínculo, a venda não entra |
| `custom_fields` do negócio e, na falta, do contato | `anuncio_campanha_id`, `anuncio_conjunto_id`, `anuncio_id`, `utm_campaign`, `anuncio_plataforma` ou `utm_source` |
| `contact.phone`, `whatsapp` ou `mobile` | a conversão devolvida à Meta |

Ele casa a venda pelo id da campanha e, só sem ele, pelo nome em `utm_campaign`. Um id nunca vai em `utm_campaign`.

O que ele responde: 200 aceito; 401 segredo diferente; 404 endereço que não é de nenhuma integração; 410 integração desligada; 503 sem o segredo colado; 400 evento que não se entende. A tela traduz cada um (`recusaDoGestor`).

Ele guarda a última situação que chega, sem comparar a hora. O `webhook-dispatcher` manda as entregas do mesmo negócio sempre na ordem (`ordem.ts`), para uma nova tentativa atrasada não devolver o valor antigo.

## Do Gestor (ou de um formulário de anúncio) para o CRM

`lead.created` no webhook de entrada, com `utm` e `ad` (exemplo em WEBHOOKS.md). A campanha do primeiro contato fica, e o negócio nasce com ela.

Quem quiser conferir ou trazer o passado lê pela API: `GET /pipelines`, `GET /contacts?created_since=` e `GET /deals?updated_since=`, com uma chave de leitura.
