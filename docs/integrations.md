# Integrações e credenciais · KYVOR CLUB

Todas as integrações são reais e já estão implementadas. Nenhuma chave foi inventada: sem a credencial, a função responde com um erro claro (ex.: `503 integration_not_configured`) em vez de simular. Passo a passo de configuração em [deployment.md](deployment.md).

| Integração | Onde está | Credenciais | Sem credencial |
|---|---|---|---|
| Supabase (Postgres, Auth, Storage, RLS) | `src/lib/supabase.ts`, `supabase/migrations` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Áreas protegidas mostram "Configuração pendente" |
| Claude API (cardápio, ficha de treino, assistente, foto de refeição, relatório) | `supabase/functions/_shared/ai.ts` | `ANTHROPIC_API_KEY` (só no backend) | Funções de IA respondem 503; motor determinístico continua calculando metas |
| Mercado Pago (assinaturas recorrentes) | `manage-subscription`, `payment-webhook` | `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`, `VITE_MERCADO_PAGO_PUBLIC_KEY` | Checkout indisponível; nada é liberado sem confirmação do provedor |
| Web Push | `send-notification`, `src/sw/sw.ts` | `VAPID_PUBLIC_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Lembretes continuam no app (in-app) |
| Agendador de lembretes | `supabase/cron.sql` | `CRON_SECRET` (+ Vault) | Lembretes não disparam sozinhos |
| CORS / retorno do checkout | `_shared/http.ts` | `ALLOWED_ORIGINS`, `APP_URL` | Chamadas de outras origens são recusadas |

## Claude API
- Modelos configuráveis em *Admin > Inteligência artificial*, por recurso: cardápios, treinos e relatórios usam `claude-opus-5-5`; assistente (`ai.model_assistant`) e foto de refeição (`ai.model_vision`) usam `claude-haiku-5-5`, bem mais barato. Também ficam lá o orçamento diário global, os preços por milhão de tokens e os limites por plano.
- O fallback de modelo no servidor (`fallbacks`) só é enviado para Opus/Sonnet; o Haiku não o suporta.
- Saída estruturada validada com Zod; uso, custo e falhas registrados em `ai_usage`.
- Regras de segurança no prompt e no código: sem diagnóstico, prescrição, substâncias ou dietas extremas; alergias e restrições sempre respeitadas; estimativa por foto sempre editável e sem percentual de gordura.

## Mercado Pago
- Checkout via `preapproval` (cartão processado só no Mercado Pago, nenhum dado de cartão passa pelo KYVOR).
- Webhook com verificação HMAC (`x-signature`), idempotência por `webhook_events` e reconsulta do recurso na API do provedor antes de alterar a assinatura.
- Acesso liberado só pelo banco (`has_active_subscription`): ativo/teste até o fim do período, carência enquanto `grace_until` não vence, cancelado até o fim do período pago.

## Status

| Integração | Código | Testes | Falta |
|---|---|---|---|
| Supabase | ✅ | RLS testado com as migrations reais (PGlite) | Criar projeto e aplicar migrations |
| Claude API | ✅ | Unitários e integração com o SDK simulado | `ANTHROPIC_API_KEY` |
| Mercado Pago | ✅ | Motor de cobrança e assinatura do webhook testados | Credenciais e URL do webhook |
| Web Push | ✅ | Agenda e horário de silêncio testados | Chaves VAPID e `cron.sql` |
