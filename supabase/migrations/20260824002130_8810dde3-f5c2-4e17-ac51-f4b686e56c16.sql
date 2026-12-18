ALTER TABLE public.task_boards DROP CONSTRAINT IF EXISTS task_boards_slug_key;
CREATE UNIQUE INDEX IF NOT EXISTS task_boards_owner_slug_key ON public.task_boards (owner_id, slug);