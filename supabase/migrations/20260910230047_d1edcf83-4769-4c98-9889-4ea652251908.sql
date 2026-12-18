CREATE TABLE public.content_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  objective text NOT NULL DEFAULT '',
  format text NOT NULL DEFAULT 'video',
  funnel text NOT NULL DEFAULT 'topo',
  channels text[] NOT NULL DEFAULT '{}',
  publish_date date,
  status text NOT NULL DEFAULT 'rascunho',
  media_url text,
  media_type text,
  thumb_url text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_items TO authenticated;
GRANT ALL ON public.content_items TO service_role;
ALTER TABLE public.content_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "content_items_select" ON public.content_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "content_items_insert" ON public.content_items FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "content_items_update" ON public.content_items FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "content_items_delete" ON public.content_items FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TRIGGER content_items_set_updated_at BEFORE UPDATE ON public.content_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.content_set_published_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'publicado' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'publicado') THEN
    NEW.published_at = COALESCE(NEW.published_at, now());
  ELSIF NEW.status <> 'publicado' THEN
    NEW.published_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER content_items_published_at BEFORE INSERT OR UPDATE ON public.content_items
  FOR EACH ROW EXECUTE FUNCTION public.content_set_published_at();

CREATE INDEX content_items_publish_date_idx ON public.content_items (publish_date);
CREATE INDEX content_items_status_idx ON public.content_items (status);

CREATE TABLE public.content_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_comments TO authenticated;
GRANT ALL ON public.content_comments TO service_role;
ALTER TABLE public.content_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "content_comments_select" ON public.content_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "content_comments_insert" ON public.content_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "content_comments_update" ON public.content_comments FOR UPDATE TO authenticated USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY "content_comments_delete" ON public.content_comments FOR DELETE TO authenticated USING (author_id = auth.uid());

CREATE TRIGGER content_comments_set_updated_at BEFORE UPDATE ON public.content_comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX content_comments_item_idx ON public.content_comments (item_id);

CREATE TABLE public.content_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.content_items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (item_id, user_id, emoji)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_reactions TO authenticated;
GRANT ALL ON public.content_reactions TO service_role;
ALTER TABLE public.content_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "content_reactions_select" ON public.content_reactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "content_reactions_insert" ON public.content_reactions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "content_reactions_delete" ON public.content_reactions FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE INDEX content_reactions_item_idx ON public.content_reactions (item_id);

CREATE POLICY "content_files_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'content-files');
CREATE POLICY "content_files_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'content-files');
CREATE POLICY "content_files_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'content-files');
CREATE POLICY "content_files_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'content-files');

INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT r.role, 'conteudo', true, true
FROM (SELECT unnest(enum_range(NULL::public.app_role)) AS role) r
WHERE NOT EXISTS (
  SELECT 1 FROM public.role_permissions rp WHERE rp.role = r.role AND rp.module_key = 'conteudo'
);