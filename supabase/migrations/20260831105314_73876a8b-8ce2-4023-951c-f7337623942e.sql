DROP POLICY IF EXISTS "Ver quadros próprios ou compartilhados" ON public.task_boards;
CREATE POLICY "Ver quadros próprios ou compartilhados"
ON public.task_boards FOR SELECT TO authenticated
USING (owner_id = auth.uid() OR public.is_board_related(id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP POLICY IF EXISTS "Ver participantes do quadro" ON public.task_board_members;
CREATE POLICY "Ver participantes do quadro"
ON public.task_board_members FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_board_owner(board_id, auth.uid()) OR public.is_board_member(board_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::public.app_role));