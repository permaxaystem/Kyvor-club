-- =============================================================================
-- KYVOR CLUB · Seed
-- Somente dados de CONFIGURAÇÃO reais. Nenhum usuário, plano ou alimento
-- fictício. Planos e preços são criados pelo administrador no painel (/admin/subscriptions).
-- Alimentos: importar TBCA/TACO com `npm run foods:import` (ver docs/integrations.md).
-- =============================================================================

insert into public.admin_settings (key, value, description) values
  ('ai.model_default', '"claude-opus-5-5"', 'Modelo Claude padrão para geração de planos e assistente'),
  ('ai.model_vision', '"claude-opus-5-5"', 'Modelo Claude para análise de refeições por foto'),
  -- Preços oficiais da Anthropic por milhão de tokens (USD). Atualize se a tabela mudar.
  ('ai.pricing_usd_per_mtok', '{
     "claude-opus-5-5":   {"input": 4.00, "output": 20.00},
     "claude-sonnet-5-5": {"input": 2.00, "output": 10.00},
     "claude-haiku-5-5":  {"input": 0.10, "output": 0.50}
   }', 'Tabela de preços para cálculo de custo de IA'),
  ('ai.max_message_chars', '2000', 'Tamanho máximo de mensagem enviada ao assistente'),
  ('ai.global_daily_budget_usd', '50', 'Teto diário de custo de IA da plataforma (bloqueia novas chamadas ao atingir)'),
  ('ai.enabled', 'true', 'Liga/desliga todas as funcionalidades de IA'),
  ('billing.grace_days_default', '5', 'Dias de carência padrão após falha de pagamento'),
  ('legal.terms_version', '"2026-11-30"', 'Versão vigente dos termos de uso'),
  ('legal.health_consent_version', '"2026-11-30"', 'Versão vigente do termo de consentimento de dados de saúde')
on conflict (key) do nothing;
