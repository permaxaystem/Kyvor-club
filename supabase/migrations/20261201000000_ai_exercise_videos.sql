-- Vídeos demonstrativos gerados por IA (scripts/generate-exercise-videos.mjs).
-- Marca a origem do vídeo para o player exibir o aviso "Gerado por IA" e
-- registra o custo das gerações em ai_generations (feature 'exercise_video').
alter type public.ai_feature add value if not exists 'exercise_video';

alter table public.exercise_videos
  add column if not exists ai_generated boolean not null default false,
  add column if not exists ai_model text check (ai_model is null or char_length(ai_model) <= 120);
