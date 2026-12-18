CREATE OR REPLACE FUNCTION public.has_module_perm(_user uuid, _module text, _edit boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND public.is_active_member(_user) AND EXISTS (
    SELECT 1 FROM public.user_roles ur JOIN public.role_permissions rp ON rp.role = ur.role
    WHERE ur.user_id = _user AND rp.module_key = _module
      AND (CASE WHEN _edit THEN rp.can_edit ELSE rp.can_view END))
$$;

ALTER POLICY "Ver quadros próprios ou compartilhados" ON public.task_boards
  USING (owner_id = auth.uid() OR public.is_board_related(id, auth.uid())
         OR public.has_role(auth.uid(),'super_admin') OR public.has_module_perm(auth.uid(),'tasks',false));
CREATE POLICY "Autorizados em tarefas editam quadros" ON public.task_boards FOR UPDATE TO authenticated
  USING (public.has_module_perm(auth.uid(),'tasks',true))
  WITH CHECK (public.has_module_perm(auth.uid(),'tasks',true));

CREATE OR REPLACE FUNCTION public.can_access_task_file(_name text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  BEGIN b := (storage.foldername(_name))[1]::uuid; EXCEPTION WHEN others THEN RETURN false; END;
  IF b IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.task_boards WHERE id = b AND owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.task_board_members WHERE board_id = b AND user_id = auth.uid() AND status = 'aceito')
      OR public.has_module_perm(auth.uid(),'tasks',false);
END; $function$;