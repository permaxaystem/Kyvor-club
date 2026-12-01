# Kiwify · receber assinaturas

A Kiwify é uma alternativa ao Mercado Pago, escolhida **por plano**: o plano com *Link do checkout Kiwify* preenchido é vendido pela Kiwify; os demais continuam no Mercado Pago.

## Como funciona

1. O assinante escolhe o plano em **Assinatura** e clica em *Continuar para o pagamento*.
2. A função `manage-subscription` cria uma assinatura **pendente** e devolve o link do checkout com `?sck=<id da assinatura>`.
3. O assinante paga na Kiwify (cartão, Pix, boleto: o que estiver habilitado no produto). O KYVOR não recebe dados de pagamento.
4. A Kiwify chama `kiwify-webhook`. A função valida a assinatura (`?signature=`, HMAC-SHA1 com o token do webhook), registra o evento uma única vez e **reconsulta a venda na API da Kiwify** antes de liberar acesso.
5. O acesso é decidido no banco (`has_active_subscription`), com as mesmas regras do Mercado Pago: período mensal/anual, carência em atraso, acesso até o fim do período quando cancelada, corte imediato em reembolso ou chargeback.

| Evento da Kiwify | Efeito no KYVOR |
|---|---|
| Compra aprovada / Assinatura renovada | Ativa ou estende o período (após confirmar a venda como `paid` na API) |
| Compra recusada / Assinatura atrasada | Abre carência (dias de carência do plano) |
| Assinatura cancelada | Mantém o acesso até o fim do período pago |
| Compra reembolsada / Chargeback | Encerra o acesso na hora (após confirmar na API) |
| Boleto/Pix gerado, carrinho abandonado, teste grátis | Ignorados |

## Passo a passo no painel da Kiwify

1. **Produto**: em *Produtos*, crie (ou edite) o produto do KYVOR CLUB com pagamento por **assinatura**. Crie um plano/oferta **mensal** e um **anual**, com os **mesmos preços** dos planos do app.
2. **Teste grátis**: deixe **desligado** (ainda não é tratado pela integração).
3. **Área de membros**: não é necessária. O acesso é o próprio app.
4. **Página de obrigado** (opcional, recomendado): `https://<SEU_DOMINIO>/subscription?checkout=return`.
5. **Links de checkout**: copie o link de cada plano/oferta (formato `https://pay.kiwify.com.br/XXXX`).
6. **Webhook**: em *Apps > Webhooks > Criar webhook*:
   - Nome: `KYVOR app`
   - URL: `https://<PROJECT_REF>.supabase.co/functions/v1/kiwify-webhook`
   - Produto: o produto de assinatura do KYVOR
   - Eventos: **Compra aprovada, Compra recusada, Compra reembolsada, Chargeback, Assinatura cancelada, Assinatura atrasada, Assinatura renovada**
   - Copie o **Token** exibido (vai para `KIWIFY_WEBHOOK_TOKEN`).
7. **API**: em *Apps > API*, crie uma chave e copie **Client ID**, **Client Secret** e **Account ID**.

## Segredos (nunca no chat, nunca com prefixo `VITE_`)

No Supabase: *Project Settings > Edge Functions > Secrets* (ou `supabase secrets set`):

```
KIWIFY_WEBHOOK_TOKEN=...
KIWIFY_CLIENT_ID=...
KIWIFY_CLIENT_SECRET=...
KIWIFY_ACCOUNT_ID=...
```

Na Vercel não há nada novo: essas chaves são só do backend.

## Publicar e ligar

1. Aplicar a migration `20261201000100_kiwify_billing.sql` (`supabase db push`).
2. Publicar as funções: `supabase functions deploy kiwify-webhook manage-subscription` (o `config.toml` já desliga a verificação de JWT só no webhook, que valida a assinatura da Kiwify).
3. No app, *Admin > Assinaturas > Planos*: edite cada plano e cole o **Link do checkout Kiwify** correspondente.
4. O botão de teste do webhook na Kiwify deve responder 200 (o pedido de teste não existe na API, então fica como `ignored`, `sale_not_found`: nada é liberado).
5. Teste com uma compra real de valor baixo (ou cupom de 100% na Kiwify, se disponível) e confira em *Admin > Pagamentos* e *Admin > Assinaturas*.

## Limitações conhecidas

- **Cancelamento** é feito pelo assinante na Kiwify (link *Gerenciar assinatura* do e-mail da compra). A API pública da Kiwify não cancela assinaturas; o webhook atualiza o app.
- **Compra fora do app** (link da Kiwify divulgado direto, sem passar pelo botão do app) só é vinculada se o comprador já tiver conta com o mesmo e-mail **e** uma tentativa pendente na Kiwify. Caso contrário, o evento fica em `webhook_events` com `error = unmatched` para tratamento manual. Divulgue sempre o link do app (landing → cadastro → assinar).
- **Cupons**: no plano da Kiwify, o cupom é aplicado no checkout da Kiwify (o campo de cupom do app some).
- **Valor registrado**: o pagamento é registrado com o preço do plano no app; mantenha o preço igual ao da Kiwify.
