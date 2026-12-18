INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT p.role, n.k, p.can_view, p.can_edit
FROM (VALUES ('marketing','overview'),('tempo_etapas','overview'),('kommo_automacoes','kommo_ajustes')) n(k, src)
JOIN public.role_permissions p ON p.module_key = n.src
WHERE NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role = p.role AND x.module_key = n.k);

INSERT INTO public.role_permissions (role, module_key, can_view, can_edit)
SELECT r.role, m.k, (r.role IN ('super_admin','admin')), (r.role IN ('super_admin','admin'))
FROM (SELECT unnest(enum_range(NULL::public.app_role)) AS role) r
CROSS JOIN (VALUES ('kommo_ajustes'),('marketing'),('tempo_etapas'),('kommo_automacoes')) m(k)
WHERE NOT EXISTS (SELECT 1 FROM public.role_permissions x WHERE x.role = r.role AND x.module_key = m.k);