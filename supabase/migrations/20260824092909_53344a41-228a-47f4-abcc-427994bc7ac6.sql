
-- GROUPS
CREATE TABLE public.chat_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_groups TO authenticated;
GRANT ALL ON public.chat_groups TO service_role;
ALTER TABLE public.chat_groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.chat_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_group_members TO authenticated;
GRANT ALL ON public.chat_group_members TO service_role;
ALTER TABLE public.chat_group_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_chat_group_member(_group uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.chat_group_members WHERE group_id = _group AND user_id = _user
  )
$$;

CREATE OR REPLACE FUNCTION public.is_chat_group_owner(_group uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.chat_groups WHERE id = _group AND created_by = _user
  )
$$;

CREATE POLICY "Ver grupos que participo" ON public.chat_groups FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_chat_group_member(id, auth.uid()));
CREATE POLICY "Criar grupos" ON public.chat_groups FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());
CREATE POLICY "Dono edita grupo" ON public.chat_groups FOR UPDATE TO authenticated
  USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "Dono apaga grupo" ON public.chat_groups FOR DELETE TO authenticated
  USING (created_by = auth.uid());

CREATE POLICY "Ver membros do grupo" ON public.chat_group_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_chat_group_owner(group_id, auth.uid()) OR public.is_chat_group_member(group_id, auth.uid()));
CREATE POLICY "Dono adiciona membros" ON public.chat_group_members FOR INSERT TO authenticated
  WITH CHECK (public.is_chat_group_owner(group_id, auth.uid()) OR user_id = auth.uid());
CREATE POLICY "Sair ou remover membro" ON public.chat_group_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_chat_group_owner(group_id, auth.uid()));

-- MESSAGES
ALTER TABLE public.chat_messages
  ALTER COLUMN recipient_id DROP NOT NULL,
  ADD COLUMN group_id uuid REFERENCES public.chat_groups(id) ON DELETE CASCADE,
  ADD COLUMN reply_to uuid,
  ADD COLUMN attachment_url text,
  ADD COLUMN attachment_name text,
  ADD COLUMN attachment_type text,
  ADD COLUMN reactions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN forwarded boolean NOT NULL DEFAULT false;

ALTER TABLE public.chat_messages ALTER COLUMN content SET DEFAULT '';

DROP POLICY IF EXISTS "Ver mensagens próprias" ON public.chat_messages;
DROP POLICY IF EXISTS "Enviar mensagens como si mesmo" ON public.chat_messages;
DROP POLICY IF EXISTS "Destinatário marca como lida" ON public.chat_messages;

CREATE POLICY "Ver mensagens próprias ou do grupo" ON public.chat_messages FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR recipient_id = auth.uid() OR (group_id IS NOT NULL AND public.is_chat_group_member(group_id, auth.uid())));
CREATE POLICY "Enviar mensagens como si mesmo" ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND (
    (group_id IS NULL AND recipient_id IS NOT NULL AND recipient_id <> auth.uid())
    OR (group_id IS NOT NULL AND recipient_id IS NULL AND public.is_chat_group_member(group_id, auth.uid()))
  ));
CREATE POLICY "Atualizar leitura e reacoes" ON public.chat_messages FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid() OR sender_id = auth.uid() OR (group_id IS NOT NULL AND public.is_chat_group_member(group_id, auth.uid())))
  WITH CHECK (recipient_id = auth.uid() OR sender_id = auth.uid() OR (group_id IS NOT NULL AND public.is_chat_group_member(group_id, auth.uid())));

-- PINNED CONVERSATIONS + FAVORITE MESSAGES
CREATE TABLE public.chat_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  peer_id uuid,
  group_id uuid REFERENCES public.chat_groups(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX chat_pins_peer_uniq ON public.chat_pins (user_id, peer_id) WHERE peer_id IS NOT NULL;
CREATE UNIQUE INDEX chat_pins_group_uniq ON public.chat_pins (user_id, group_id) WHERE group_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_pins TO authenticated;
GRANT ALL ON public.chat_pins TO service_role;
ALTER TABLE public.chat_pins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Gerenciar fixados proprios" ON public.chat_pins FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.chat_message_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  favorite boolean NOT NULL DEFAULT false,
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, message_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_message_flags TO authenticated;
GRANT ALL ON public.chat_message_flags TO service_role;
ALTER TABLE public.chat_message_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Gerenciar marcacoes proprias" ON public.chat_message_flags FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_groups;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_group_members;
