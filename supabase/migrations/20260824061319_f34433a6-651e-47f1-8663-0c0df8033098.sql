CREATE OR REPLACE FUNCTION public.chat_directory()
RETURNS TABLE (id uuid, full_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.active = true
    AND p.id <> auth.uid()
$$;

REVOKE ALL ON FUNCTION public.chat_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_directory() TO authenticated;