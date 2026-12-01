-- Moderator remarks as a checklist the host can work through: [{ field, label, note, auto }].
alter table public.retreats add column if not exists review_items jsonb not null default '[]';
