-- 1. Add prize_pool, banner_url, rules_image_url, and rules_text columns to public.events
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS prize_pool TEXT DEFAULT 'Prize Pool Updating',
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS rules_image_url TEXT,
  ADD COLUMN IF NOT EXISTS rules_text TEXT;

-- 2. Rename requested events & align all active fest events to single-day January 8, 2027
UPDATE public.events
SET name = 'Codex'
WHERE event_code = 'SRI27-CODE' OR LOWER(name) LIKE '%coding%debug%';

UPDATE public.events
SET name = 'Hiest & Seek'
WHERE event_code IN ('SRI27-HUNT', 'SRI27-TREASURE') OR LOWER(name) LIKE '%treasure hunt%';

UPDATE public.events
SET name = 'Inquizitive'
WHERE event_code = 'SRI27-QUIZ' OR LOWER(name) LIKE '%quiz%';

UPDATE public.events
SET
  date = '2027-01-08',
  prize_pool = COALESCE(NULLIF(TRIM(prize_pool), ''), 'Prize Pool Updating')
WHERE category IS DISTINCT FROM 'SYSTEM'
  AND event_code NOT IN ('COPPER_SYS_CONFIG', 'CERT_TEMPLATE_CONFIG');

-- 3. Create public.gallery_items (public read, Admin-only write)
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT DEFAULT '',
  img TEXT NOT NULL,
  height INTEGER NOT NULL DEFAULT 360 CHECK (height >= 160 AND height <= 800),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.gallery_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.gallery_items TO authenticated;

DROP POLICY IF EXISTS "Public can view gallery items" ON public.gallery_items;
CREATE POLICY "Public can view gallery items"
  ON public.gallery_items FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert gallery items" ON public.gallery_items;
CREATE POLICY "Admins can insert gallery items"
  ON public.gallery_items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_srishti_admin());

DROP POLICY IF EXISTS "Admins can update gallery items" ON public.gallery_items;
CREATE POLICY "Admins can update gallery items"
  ON public.gallery_items FOR UPDATE
  TO authenticated
  USING (public.is_srishti_admin())
  WITH CHECK (public.is_srishti_admin());

DROP POLICY IF EXISTS "Admins can delete gallery items" ON public.gallery_items;
CREATE POLICY "Admins can delete gallery items"
  ON public.gallery_items FOR DELETE
  TO authenticated
  USING (public.is_srishti_admin());

INSERT INTO public.gallery_items (title, img, height, display_order)
SELECT v.title, v.img, v.height, v.display_order
FROM (
  VALUES
    ('Main Stage', 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=600&auto=format&fit=crop', 400, 1),
    ('Coding Arena', 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=600&auto=format&fit=crop', 250, 2),
    ('Cultural Night', 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=600&auto=format&fit=crop', 600, 3),
    ('Robotics Track', 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=600&auto=format&fit=crop', 350, 4),
    ('Campus Hunt', 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=600&auto=format&fit=crop', 450, 5),
    ('Circuit Lab', 'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=600&auto=format&fit=crop', 300, 6),
    ('Digital Art', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600&auto=format&fit=crop', 500, 7),
    ('Keynote Session', 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=600&auto=format&fit=crop', 350, 8),
    ('Team Synergy', 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=600&auto=format&fit=crop', 550, 9),
    ('Cyber Grid', 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=600&auto=format&fit=crop', 400, 10)
) AS v(title, img, height, display_order)
WHERE NOT EXISTS (SELECT 1 FROM public.gallery_items);

-- 4. Create public Supabase Storage bucket 'fest-media' (Admin-only upload/update/delete)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fest-media',
  'fest-media',
  true,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read fest-media" ON storage.objects;
CREATE POLICY "Public read fest-media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'fest-media');

DROP POLICY IF EXISTS "Admins upload fest-media" ON storage.objects;
CREATE POLICY "Admins upload fest-media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'fest-media' AND public.is_srishti_admin());

DROP POLICY IF EXISTS "Admins update fest-media" ON storage.objects;
CREATE POLICY "Admins update fest-media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'fest-media' AND public.is_srishti_admin())
  WITH CHECK (bucket_id = 'fest-media' AND public.is_srishti_admin());

DROP POLICY IF EXISTS "Admins delete fest-media" ON storage.objects;
CREATE POLICY "Admins delete fest-media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'fest-media' AND public.is_srishti_admin());
