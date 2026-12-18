ALTER POLICY "Ver quadros próprios ou compartilhados" ON public.task_boards
  USING (owner_id = auth.uid() OR public.is_board_related(id, auth.uid()) OR public.has_role(auth.uid(),'super_admin'));
DROP POLICY IF EXISTS "Autorizados em tarefas editam quadros" ON public.task_boards;
CREATE OR REPLACE FUNCTION public.can_access_task_file(_name text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  BEGIN b := (storage.foldername(_name))[1]::uuid; EXCEPTION WHEN others THEN RETURN false; END;
  IF b IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.task_boards WHERE id = b AND owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.task_board_members WHERE board_id = b AND user_id = auth.uid() AND status = 'aceito');
END; $function$;