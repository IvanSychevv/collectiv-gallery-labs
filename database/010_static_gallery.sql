BEGIN;
-- Legacy artwork purchases retain all name/price/date snapshots in order_items.
ALTER TABLE order_items DROP COLUMN IF EXISTS artwork_id;
-- No CASCADE: stop if an unexpected dependent object exists.
DROP TABLE IF EXISTS artwork_properties;
DROP TABLE IF EXISTS artwork_images;
DROP TABLE IF EXISTS artworks;
DROP TABLE IF EXISTS artists;
-- Keep only organisers/categories actually referenced by ticket products.
DELETE FROM manufacturers m WHERE NOT EXISTS(SELECT 1 FROM products p WHERE p.manufacturer_id=m.id);
DELETE FROM categories c WHERE NOT EXISTS(SELECT 1 FROM products p WHERE p.category_id=c.id);
COMMIT;
