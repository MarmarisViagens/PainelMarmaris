CREATE TABLE public.chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  peer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id uuid REFERENCES public.chat_groups(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_threads_scope_chk CHECK (
    (group_id IS NOT NULL AND peer_id IS NULL) OR (group_id IS NULL AND peer_id IS NOT NULL)
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_threads TO authenticated;
GRANT ALL ON public.chat_threads TO service_role;

ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver threads das minhas conversas" ON public.chat_threads
FOR SELECT TO authenticated
USING (
  created_by = auth.uid()
  OR peer_id = auth.uid()
  OR (group_id IS NOT NULL AND public.is_chat_group_member(group_id, auth.uid()))
);

CREATE POLICY "Criar thread nas minhas conversas" ON public.chat_threads
FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND (
    (peer_id IS NOT NULL AND peer_id <> auth.uid())
    OR (group_id IS NOT NULL AND public.is_chat_group_member(group_id, auth.uid()))
  )
);

CREATE POLICY "Autor edita a thread" ON public.chat_threads
FOR UPDATE TO authenticated
USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());

CREATE POLICY "Autor apaga a thread" ON public.chat_threads
FOR DELETE TO authenticated
USING (created_by = auth.uid());

ALTER TABLE public.chat_messages
  ADD COLUMN thread_id uuid REFERENCES public.chat_threads(id) ON DELETE CASCADE;

CREATE INDEX chat_messages_thread_id_idx ON public.chat_messages (thread_id);