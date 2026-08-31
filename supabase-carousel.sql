-- Run this in your Supabase SQL editor after supabase-setup.sql

-- ── Carousel apps / personas / templates ──────────────────────────────────────
--
-- Same shape as public.spaces: the object rides in `data`, so the model can grow
-- without a migration. Three tables rather than one blob because an app is
-- shared by every template that promotes it, and a persona by every template it
-- appears in — editing the OnceADay pitch must not mean editing six templates.

CREATE TABLE IF NOT EXISTS public.carousel_apps (
  id         TEXT        PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT        NOT NULL,
  data       JSONB       NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.carousel_personas (
  id         TEXT        PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT        NOT NULL,
  data       JSONB       NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.carousel_templates (
  id         TEXT        PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       TEXT        NOT NULL,
  data       JSONB       NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER carousel_apps_updated_at
  BEFORE UPDATE ON public.carousel_apps
  FOR EACH ROW EXECUTE PROCEDURE public.touch_updated_at();

CREATE TRIGGER carousel_personas_updated_at
  BEFORE UPDATE ON public.carousel_personas
  FOR EACH ROW EXECUTE PROCEDURE public.touch_updated_at();

CREATE TRIGGER carousel_templates_updated_at
  BEFORE UPDATE ON public.carousel_templates
  FOR EACH ROW EXECUTE PROCEDURE public.touch_updated_at();

ALTER TABLE public.carousel_apps      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carousel_personas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carousel_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users manage own carousel apps"
  ON public.carousel_apps FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users manage own carousel personas"
  ON public.carousel_personas FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users manage own carousel templates"
  ON public.carousel_templates FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
