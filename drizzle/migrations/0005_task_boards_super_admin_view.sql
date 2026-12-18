ALTER POLICY "Ver quadros próprios ou compartilhados" ON public.task_boards
  USING (owner_id = auth.uid() OR public.is_board_related(id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));