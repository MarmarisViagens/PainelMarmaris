CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.meeting_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente',
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, user_id)
);

CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_meetings_starts_at ON public.meetings(starts_at);
CREATE INDEX idx_meeting_participants_user ON public.meeting_participants(user_id);
CREATE INDEX idx_notes_user ON public.notes(user_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.meetings TO authenticated;
GRANT ALL ON public.meetings TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_participants TO authenticated;
GRANT ALL ON public.meeting_participants TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notes TO authenticated;
GRANT ALL ON public.notes TO service_role;

CREATE OR REPLACE FUNCTION public.is_meeting_participant(_meeting uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.meeting_participants WHERE meeting_id = _meeting AND user_id = _user
  )
$$;

CREATE OR REPLACE FUNCTION public.is_meeting_owner(_meeting uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user = auth.uid() AND EXISTS (
    SELECT 1 FROM public.meetings WHERE id = _meeting AND created_by = _user
  )
$$;

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "meetings_select" ON public.meetings FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_meeting_participant(id, auth.uid()));
CREATE POLICY "meetings_insert" ON public.meetings FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());
CREATE POLICY "meetings_update" ON public.meetings FOR UPDATE TO authenticated
  USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "meetings_delete" ON public.meetings FOR DELETE TO authenticated
  USING (created_by = auth.uid());

CREATE POLICY "mp_select" ON public.meeting_participants FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_meeting_owner(meeting_id, auth.uid()) OR public.is_meeting_participant(meeting_id, auth.uid()));
CREATE POLICY "mp_insert" ON public.meeting_participants FOR INSERT TO authenticated
  WITH CHECK (public.is_meeting_owner(meeting_id, auth.uid()));
CREATE POLICY "mp_update" ON public.meeting_participants FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_meeting_owner(meeting_id, auth.uid()))
  WITH CHECK (user_id = auth.uid() OR public.is_meeting_owner(meeting_id, auth.uid()));
CREATE POLICY "mp_delete" ON public.meeting_participants FOR DELETE TO authenticated
  USING (public.is_meeting_owner(meeting_id, auth.uid()) OR user_id = auth.uid());

CREATE POLICY "notes_all" ON public.notes FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TRIGGER meetings_set_updated_at BEFORE UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER notes_set_updated_at BEFORE UPDATE ON public.notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();