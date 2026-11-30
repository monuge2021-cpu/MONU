BEGIN;
ALTER TABLE public.whatsapp_number_registry ADD COLUMN IF NOT EXISTS folder text NOT NULL DEFAULT 'Home', ADD COLUMN IF NOT EXISTS trashed boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS public.whatsapp_number_folders (user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80 AND lower(name) NOT IN ('home','trash')), PRIMARY KEY(user_id,name));
ALTER TABLE public.whatsapp_number_folders ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_number_folders ON public.whatsapp_number_folders FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
GRANT SELECT, INSERT ON public.whatsapp_number_folders TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
