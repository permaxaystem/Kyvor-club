-- Reduz custo de IA: assistente e foto de refeição passam a usar o Claude Haiku 5.5.
-- Cardápios, treinos, trocas e relatórios continuam no modelo padrão (Opus).
-- Só altera o modelo de foto se ainda estiver no valor original da instalação
-- (preserva uma escolha diferente feita no painel).
insert into public.admin_settings (key, value, description) values
  ('ai.model_assistant', '"claude-haiku-5-5"', 'Modelo Claude do assistente (chat)')
on conflict (key) do nothing;

update public.admin_settings
   set value = '"claude-haiku-5-5"', updated_at = now()
 where key = 'ai.model_vision' and value = '"claude-opus-5-5"'::jsonb;

update public.admin_settings
   set description = 'Modelo Claude para cardápios, treinos, trocas de refeição e relatórios'
 where key = 'ai.model_default';
