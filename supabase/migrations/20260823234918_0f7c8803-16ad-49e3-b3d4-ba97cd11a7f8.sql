-- 1) Restrict SECURITY DEFINER helpers to the calling user only
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE OR REPLACE FUNCTION public.is_board_owner(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.task_boards WHERE id = _board AND owner_id = _user
  )
$$;

CREATE OR REPLACE FUNCTION public.is_board_member(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.task_board_members
    WHERE board_id = _board AND user_id = _user AND status = 'aceito'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_board_related(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.task_board_members
    WHERE board_id = _board AND user_id = _user AND status IN ('pendente','aceito')
  )
$$;

-- 2) Ownership-aware storage policies for task attachments
CREATE OR REPLACE FUNCTION public.can_access_task_file(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE b uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  BEGIN
    b := (storage.foldername(_name))[1]::uuid;
  EXCEPTION WHEN others THEN
    RETURN false;
  END;
  IF b IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.task_boards WHERE id = b AND owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.task_board_members
                 WHERE board_id = b AND user_id = auth.uid() AND status = 'aceito');
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_task_file(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_task_file(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_task_file(text) TO service_role;

DROP POLICY IF EXISTS "Autenticados veem anexos de tarefas" ON storage.objects;
DROP POLICY IF EXISTS "Autenticados enviam anexos de tarefas" ON storage.objects;
DROP POLICY IF EXISTS "Autenticados atualizam anexos de tarefas" ON storage.objects;
DROP POLICY IF EXISTS "Autenticados removem anexos de tarefas" ON storage.objects;

CREATE POLICY "Membros veem anexos do quadro" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'task-files' AND public.can_access_task_file(name));

CREATE POLICY "Membros enviam anexos do quadro" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'task-files' AND public.can_access_task_file(name));

CREATE POLICY "Membros atualizam anexos do quadro" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'task-files' AND public.can_access_task_file(name))
WITH CHECK (bucket_id = 'task-files' AND public.can_access_task_file(name));

CREATE POLICY "Membros removem anexos do quadro" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'task-files' AND public.can_access_task_file(name));