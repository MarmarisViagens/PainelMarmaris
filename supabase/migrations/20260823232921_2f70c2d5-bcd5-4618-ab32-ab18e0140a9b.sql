CREATE TABLE public.task_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.task_board_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.task_boards(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aceito','recusado')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_id, user_id)
);

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS ref_id uuid;

CREATE OR REPLACE FUNCTION public.is_board_owner(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.task_boards WHERE id = _board AND owner_id = _user)
$$;

CREATE OR REPLACE FUNCTION public.is_board_member(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.task_board_members
    WHERE board_id = _board AND user_id = _user AND status = 'aceito'
  )
$$;

CREATE OR REPLACE FUNCTION public.is_board_related(_board uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.task_board_members
    WHERE board_id = _board AND user_id = _user AND status IN ('pendente','aceito')
  )
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_boards TO authenticated;
GRANT ALL ON public.task_boards TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_board_members TO authenticated;
GRANT ALL ON public.task_board_members TO service_role;

ALTER TABLE public.task_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_board_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver quadros próprios ou compartilhados"
  ON public.task_boards FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_board_related(id, auth.uid()));

CREATE POLICY "Criar quadros próprios"
  ON public.task_boards FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Dono edita o quadro"
  ON public.task_boards FOR UPDATE TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Dono apaga o quadro"
  ON public.task_boards FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

CREATE POLICY "Ver participantes do quadro"
  ON public.task_board_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_board_owner(board_id, auth.uid()) OR public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Dono convida participantes"
  ON public.task_board_members FOR INSERT TO authenticated
  WITH CHECK (public.is_board_owner(board_id, auth.uid()) AND invited_by = auth.uid());

CREATE POLICY "Convidado responde ou dono ajusta"
  ON public.task_board_members FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_board_owner(board_id, auth.uid()))
  WITH CHECK (user_id = auth.uid() OR public.is_board_owner(board_id, auth.uid()));

CREATE POLICY "Sair do quadro ou remover participante"
  ON public.task_board_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_board_owner(board_id, auth.uid()));