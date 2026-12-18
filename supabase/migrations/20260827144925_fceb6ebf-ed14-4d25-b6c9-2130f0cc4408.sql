ALTER TABLE public.kommo_leads ADD COLUMN IF NOT EXISTS phone text, ADD COLUMN IF NOT EXISTS uf text;
CREATE INDEX IF NOT EXISTS kommo_leads_uf_idx ON public.kommo_leads (uf);