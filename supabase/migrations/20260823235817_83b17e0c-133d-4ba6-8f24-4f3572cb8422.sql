INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT 'super_admin'::public.app_role, module_key, true, true
FROM (SELECT DISTINCT module_key FROM public.role_permissions) m
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (role = _role OR role = 'super_admin'::public.app_role)
  )
$function$;