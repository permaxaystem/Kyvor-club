-- Idempotência dos lembretes: um lembrete por usuário/tipo/horário agendado.
create unique index if not exists notifications_dedupe_idx on public.notifications (user_id, kind, scheduled_for);
