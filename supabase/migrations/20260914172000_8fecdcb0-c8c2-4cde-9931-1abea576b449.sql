CREATE TABLE public.activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  table_name text NOT NULL,
  record_id uuid,
  action text NOT NULL CHECK (action IN ('insert','update','delete')),
  summary text NOT NULL DEFAULT '',
  before jsonb,
  after jsonb,
  undone_at timestamptz,
  undone_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;

ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver o proprio historico"
  ON public.activity_log FOR SELECT TO authenticated
  USING (actor_id = auth.uid());

CREATE POLICY "Admins veem todo o historico"
  ON public.activity_log FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX activity_log_actor_created_idx ON public.activity_log (actor_id, created_at DESC);
CREATE INDEX activity_log_record_idx ON public.activity_log (table_name, record_id);

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_before jsonb;
  v_after jsonb;
  v_row jsonb;
  v_label text;
  v_action text;
  v_rid uuid;
BEGIN
  IF v_actor IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := 'insert'; v_after := to_jsonb(NEW); v_row := v_after;
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := 'update'; v_before := to_jsonb(OLD); v_after := to_jsonb(NEW); v_row := v_after;
    IF v_before = v_after THEN RETURN NEW; END IF;
  ELSE
    v_action := 'delete'; v_before := to_jsonb(OLD); v_row := v_before;
  END IF;

  BEGIN
    v_rid := (v_row ->> 'id')::uuid;
  EXCEPTION WHEN others THEN
    v_rid := NULL;
  END;

  v_label := COALESCE(
    NULLIF(v_row ->> 'title', ''),
    NULLIF(v_row ->> 'name', ''),
    NULLIF(v_row ->> 'full_name', ''),
    NULLIF(left(v_row ->> 'content', 60), ''),
    NULLIF(v_row ->> 'module_key', ''),
    NULLIF(v_row ->> 'role', ''),
    ''
  );

  INSERT INTO public.activity_log (actor_id, table_name, record_id, action, summary, before, after)
  VALUES (v_actor, TG_TABLE_NAME, v_rid, v_action, v_label, v_before, v_after);

  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'task_boards','task_board_members',
    'content_items','content_comments',
    'meetings','meeting_participants',
    'notes',
    'kommo_issues','kommo_issue_comments','kommo_issue_occurrences',
    'area_maturity','areas','profiles','user_roles','role_permissions'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_activity()',
      t || '_activity_log', t
    );
  END LOOP;
END $$;