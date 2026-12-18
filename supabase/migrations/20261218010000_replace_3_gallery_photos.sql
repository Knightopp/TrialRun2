-- Replace first 3 seeded stock gallery items with official rotated fest photos
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY display_order ASC, created_at ASC) AS rn
  FROM public.gallery_items
)
UPDATE public.gallery_items g
SET
  img = CASE o.rn
    WHEN 1 THEN '/assets/gallery/gallery-1.jpg'
    WHEN 2 THEN '/assets/gallery/gallery-2.jpg'
    WHEN 3 THEN '/assets/gallery/gallery-3.jpg'
    ELSE g.img
  END,
  title = CASE o.rn
    WHEN 1 THEN 'Fest Mascot'
    WHEN 2 THEN 'Pro Night Stage'
    WHEN 3 THEN 'Srishti Crowd'
    ELSE g.title
  END,
  height = CASE o.rn
    WHEN 1 THEN 460
    WHEN 2 THEN 460
    WHEN 3 THEN 340
    ELSE g.height
  END
FROM ordered o
WHERE g.id = o.id
  AND o.rn IN (1, 2, 3);
