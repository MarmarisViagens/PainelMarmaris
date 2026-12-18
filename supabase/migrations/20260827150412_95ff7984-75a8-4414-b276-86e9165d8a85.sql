ALTER TABLE public.kommo_leads ADD COLUMN IF NOT EXISTS destinos text[];
CREATE INDEX IF NOT EXISTS kommo_leads_destinos_idx ON public.kommo_leads USING gin(destinos);