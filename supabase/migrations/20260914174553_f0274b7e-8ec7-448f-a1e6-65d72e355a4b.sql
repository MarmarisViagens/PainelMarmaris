CREATE OR REPLACE FUNCTION public.kommo_stage_times(_pipeline bigint, _from timestamptz, _to timestamptz)
RETURNS TABLE(pos integer, from_status_id bigint, from_name text, to_status_id bigint, to_name text, leads integer, avg_hours numeric, median_hours numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH stages AS (
  SELECT id, name, sort, row_number() OVER (ORDER BY sort, id) AS rn
  FROM kommo_statuses WHERE pipeline_id = _pipeline AND sort < 10000
),
pairs AS (
  SELECT a.rn::int AS pos, a.id AS a_id, a.name AS a_name, b.id AS b_id, b.name AS b_name
  FROM stages a JOIN stages b ON b.rn = a.rn + 1
),
firsts AS (
  SELECT lead_id, to_status_id, min(changed_at) AS at
  FROM kommo_lead_stage_events
  GROUP BY 1, 2
),
durs AS (
  SELECT p.pos, p.a_id, p.a_name, p.b_id, p.b_name,
         extract(epoch FROM (fb.at - fa.at)) / 3600.0 AS hours
  FROM pairs p
  JOIN firsts fa ON fa.to_status_id = p.a_id
  JOIN firsts fb ON fb.to_status_id = p.b_id AND fb.lead_id = fa.lead_id AND fb.at > fa.at
  WHERE fa.at >= _from AND fa.at < _to
)
SELECT pos, a_id, a_name, b_id, b_name, count(*)::int,
       round(avg(hours)::numeric, 2),
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY hours))::numeric, 2)
FROM durs
GROUP BY 1, 2, 3, 4, 5
ORDER BY 1;
$$;

CREATE OR REPLACE FUNCTION public.kommo_stage_times_by_user(_a bigint, _b bigint, _from timestamptz, _to timestamptz)
RETURNS TABLE(user_id bigint, user_name text, leads integer, avg_hours numeric, median_hours numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH firsts AS (
  SELECT lead_id, to_status_id, min(changed_at) AS at
  FROM kommo_lead_stage_events WHERE to_status_id IN (_a, _b)
  GROUP BY 1, 2
),
durs AS (
  SELECT l.responsible_user_id AS uid,
         extract(epoch FROM (fb.at - fa.at)) / 3600.0 AS hours
  FROM firsts fa
  JOIN firsts fb ON fb.lead_id = fa.lead_id AND fb.to_status_id = _b AND fb.at > fa.at
  JOIN kommo_leads l ON l.id = fa.lead_id
  WHERE fa.to_status_id = _a AND fa.at >= _from AND fa.at < _to
)
SELECT d.uid, coalesce(u.name, 'Sem responsável'), count(*)::int,
       round(avg(d.hours)::numeric, 2),
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY d.hours))::numeric, 2)
FROM durs d LEFT JOIN kommo_users u ON u.id = d.uid
GROUP BY 1, 2
ORDER BY 4;
$$;

CREATE OR REPLACE FUNCTION public.kommo_stage_stuck(_status bigint, _limit integer DEFAULT 20)
RETURNS TABLE(lead_id bigint, lead_name text, user_name text, entered_at timestamptz, days numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH entradas AS (
  SELECT lead_id, max(changed_at) AS at
  FROM kommo_lead_stage_events WHERE to_status_id = _status
  GROUP BY 1
)
SELECT l.id, l.name, coalesce(u.name, 'Sem responsável'), e.at,
       round((extract(epoch FROM (now() - coalesce(e.at, l.created_at_kommo))) / 86400.0)::numeric, 1)
FROM kommo_leads l
LEFT JOIN entradas e ON e.lead_id = l.id
LEFT JOIN kommo_users u ON u.id = l.responsible_user_id
WHERE l.status_id = _status
ORDER BY coalesce(e.at, l.created_at_kommo) ASC NULLS LAST
LIMIT _limit;
$$;

REVOKE ALL ON FUNCTION public.kommo_stage_times(bigint, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.kommo_stage_times_by_user(bigint, bigint, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.kommo_stage_stuck(bigint, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kommo_stage_times(bigint, timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kommo_stage_times_by_user(bigint, bigint, timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.kommo_stage_stuck(bigint, integer) TO authenticated, service_role;