-- Replace seeded dummy sponsors with official sole sponsor: Josco Jewellers
DELETE FROM public.sponsors
WHERE id IN ('sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5', 'sp-6')
   OR LOWER(name) IN (
     'google for developers',
     'kerala startup mission',
     'red bull',
     'github education',
     'intel oneapi',
     'iedc thrissur'
   );

INSERT INTO public.sponsors (id, name, tier, logo, website, display_order)
VALUES (
  'sp-josco',
  'Josco Jewellers',
  'OFFICIAL SPONSOR',
  '/assets/josco-jewellers.png',
  'https://www.joscojewellers.com',
  1
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  tier = EXCLUDED.tier,
  logo = EXCLUDED.logo,
  website = EXCLUDED.website,
  display_order = EXCLUDED.display_order,
  updated_at = NOW();
