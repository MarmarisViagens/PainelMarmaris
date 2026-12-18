ALTER TABLE public.task_boards
  ADD COLUMN IF NOT EXISTS columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS task_boards_set_updated_at ON public.task_boards;
CREATE TRIGGER task_boards_set_updated_at
BEFORE UPDATE ON public.task_boards
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "Membros aceitos editam o conteúdo do quadro" ON public.task_boards;
CREATE POLICY "Membros aceitos editam o conteúdo do quadro"
ON public.task_boards FOR UPDATE TO authenticated
USING (public.is_board_member(id, auth.uid()))
WITH CHECK (public.is_board_member(id, auth.uid()));