# Integrações e credenciais · KYVOR CLUB

Todas as integrações são reais e já estão implementadas. Nenhuma chave foi inventada: sem a credencial, a função responde com um erro claro (ex.: `503 integration_not_configured`) em vez de simular. Passo a passo de configuração em [deployment.md](deployment.md).

| Integração | Onde está | Credenciais | Sem credencial |
|---|---|---|---|
| Supabase (Postgres, Auth, Storage, RLS) | `src/lib/supabase.ts`, `supabase/migrations` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Áreas protegidas mostram "Configuração pendente" |
| Claude API (cardápio, ficha de treino, assistente, foto de refeição, relatório) | `supabase/functions/_shared/ai.ts` | `ANTHROPIC_API_KEY` (só no backend) | Funções de IA respondem 503; motor determinístico continua calculando metas |
| Mercado Pago (assinaturas recorrentes) | `manage-subscription`, `payment-webhook` | `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`, `VITE_MERCADO_PAGO_PUBLIC_KEY` | Checkout indisponível; nada é liberado sem confirmação do provedor |
| Kiwify (assinaturas, por plano) | `manage-subscription`, `kiwify-webhook` | `KIWIFY_WEBHOOK_TOKEN`, `KIWIFY_CLIENT_ID`, `KIWIFY_CLIENT_SECRET`, `KIWIFY_ACCOUNT_ID` | Webhook responde 503 e a Kiwify reenvia; nada é liberado sem a venda confirmada na API |
| Web Push | `send-notification`, `src/sw/sw.ts` | `VAPID_PUBLIC_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Lembretes continuam no app (in-app) |
| Convite com acesso cortesia | `admin-invite-user`, `supabase/templates/invite.html` | `SUPABASE_SERVICE_ROLE_KEY` (já usado) + modelo *Invite user* no Dashboard | Botão responde com erro claro; nada é liberado sem a função |
| Agendador de lembretes | `supabase/cron.sql` | `CRON_SECRET` (+ Vault) | Lembretes não disparam sozinhos |
| Vídeos demonstrativos por IA (Vercel AI Gateway, Veo 3.1) | `scripts/generate-exercise-videos.ts` (roda fora do app, por um administrador) | `AI_GATEWAY_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (só no ambiente de quem roda o script) | Nada é gerado; vídeos continuam podendo ser enviados manualmente em *Admin > Vídeos* |
| CORS / retorno do checkout | `_shared/http.ts` | `ALLOWED_ORIGINS`, `APP_URL` | Chamadas de outras origens são recusadas |

## Claude API
- Modelos configuráveis em *Admin > Inteligência artificial*, por recurso: cardápios, treinos e relatórios usam `claude-opus-5-5`; assistente (`ai.model_assistant`) e foto de refeição (`ai.model_vision`) usam `claude-haiku-5-5`, bem mais barato. Também ficam lá o orçamento diário global, os preços por milhão de tokens e os limites por plano.
- O fallback de modelo no servidor (`fallbacks`) só é enviado para Opus/Sonnet; o Haiku não o suporta.
- Saída estruturada validada com Zod; uso, custo e falhas registrados em `ai_usage`.
- Regras de segurança no prompt e no código: sem diagnóstico, prescrição, substâncias ou dietas extremas; alergias e restrições sempre respeitadas; estimativa por foto sempre editável e sem percentual de gordura.

## Vídeos demonstrativos por IA
- `npm run videos:generate` lista os exercícios sem vídeo e mostra o custo estimado (simulação; nada é gasto). Com `-- --confirm` gera de fato. Padrão: `google/veo-3.1-fast-generate-001`, 8 s, 720p, sem áudio (US$ 0,10/s); `--model google/veo-3.1-lite-generate-001` custa US$ 0,03/s.
- Cada vídeo é enviado ao bucket privado `exercise-videos` **oculto** (`is_active = false`, `ai_generated = true`) e vinculado ao exercício que ainda não tinha vídeo. Assinantes só o veem depois que um administrador assistir e publicar em *Admin > Vídeos*. O player mostra o selo "Gerado por IA".
- Custo, latência e status de cada geração ficam em `ai_usage`/`ai_generations` (feature `exercise_video`).
- Em duas etapas (gerar agora, enviar depois): `--save-dir <pasta> --exercises-json <lista.json>` e depois `--upload-dir <pasta>`.
- Use uma chave do AI Gateway com teto de gasto e validade curta. O AI Gateway exige cartão cadastrado no time da Vercel.

## Mercado Pago
- Checkout via `preapproval` (cartão processado só no Mercado Pago, nenhum dado de cartão passa pelo KYVOR).
- Webhook com verificação HMAC (`x-signature`), idempotência por `webhook_events` e reconsulta do recurso na API do provedor antes de alterar a assinatura.
- Acesso liberado só pelo banco (`has_active_subscription`): ativo/teste até o fim do período, carência enquanto `grace_until` não vence, cancelado até o fim do período pago.

## Kiwify
- Opcional e por plano: com **Link do checkout Kiwify** preenchido em *Admin > Assinaturas > Planos*, o botão de assinar leva ao checkout da Kiwify com `?sck=<id da assinatura pendente>`; vazio, segue no Mercado Pago.
- Webhook `kiwify-webhook`: valida `?signature=` (HMAC-SHA1 do corpo bruto com `KIWIFY_WEBHOOK_TOKEN`), idempotência por `webhook_events` (provider `kiwify`) e, antes de liberar ou estornar acesso, reconsulta a venda em `GET /v1/sales/{order_id}` da API pública.
- Vínculo com a conta: id da assinatura na Kiwify → `sck` → e-mail do comprador (só para compra aprovada, e só se houver assinatura pendente na Kiwify desse usuário). Compra sem vínculo fica em `webhook_events` com `error = unmatched`.
- Eventos: compra aprovada e assinatura renovada liberam/estendem o período; compra recusada e assinatura atrasada abrem carência; assinatura cancelada mantém o acesso até o fim do período pago; reembolso e chargeback encerram na hora. Teste grátis da Kiwify ainda não é tratado (deixe o teste grátis desligado no produto).
- Cancelamento é feito pelo assinante na Kiwify (a API pública não cancela assinaturas); o webhook atualiza o KYVOR. Passo a passo em [kiwify.md](kiwify.md).

## Status

| Integração | Código | Testes | Falta |
|---|---|---|---|
| Supabase | ✅ | RLS testado com as migrations reais (PGlite) | Criar projeto e aplicar migrations |
| Claude API | ✅ | Unitários e integração com o SDK simulado | `ANTHROPIC_API_KEY` |
| Mercado Pago | ✅ | Motor de cobrança e assinatura do webhook testados | Credenciais e URL do webhook |
| Vídeos por IA | ✅ | Funções puras do script testadas | Cartão no AI Gateway, gerar e revisar os vídeos |
| Web Push | ✅ | Agenda e horário de silêncio testados | Chaves VAPID e `cron.sql` |
| Kiwify | ✅ | Assinatura do webhook (vetor oficial), regras de evento e migration testadas | Produtos/planos na Kiwify, webhook e credenciais da API |
