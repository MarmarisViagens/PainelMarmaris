INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT r, 'chat', true, true
FROM unnest(ARRAY['super_admin','admin','gestor','vendedor','convidado']::public.app_role[]) AS r
WHERE NOT EXISTS (
  SELECT 1 FROM public.role_permissions rp WHERE rp.role = r AND rp.module_key = 'chat'
);