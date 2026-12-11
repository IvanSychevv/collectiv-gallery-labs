BEGIN;
-- Preserve every existing artwork and its IDs; foreign keys follow table renames.
ALTER TABLE products RENAME TO artworks;
ALTER TABLE product_properties RENAME TO artwork_properties;
ALTER TABLE product_images RENAME TO artwork_images;
ALTER TABLE order_items RENAME COLUMN product_id TO artwork_id;
CREATE TABLE products (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 manufacturer_id BIGINT REFERENCES manufacturers(id) ON DELETE SET NULL,
 category_id BIGINT REFERENCES categories(id) ON DELETE SET NULL,
 name VARCHAR(255) NOT NULL, alias VARCHAR(255) NOT NULL UNIQUE,
 short_description TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 price NUMERIC(10,2) NOT NULL CHECK(price>=0), image VARCHAR(255) NOT NULL DEFAULT 'images/about-visit.jpg',
 available BOOLEAN NOT NULL DEFAULT true,
 audience VARCHAR(10) NOT NULL DEFAULT 'adult' CHECK(audience IN ('adult','child')),
 meta_keywords VARCHAR(255) NOT NULL DEFAULT '',meta_description VARCHAR(255) NOT NULL DEFAULT '',meta_title VARCHAR(255) NOT NULL DEFAULT ''
);
CREATE TABLE product_properties (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 property_name VARCHAR(255) NOT NULL,property_value TEXT NOT NULL,property_price NUMERIC(10,2) NOT NULL DEFAULT 0,
 UNIQUE(product_id,property_name)
);
CREATE TABLE product_images (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,image VARCHAR(255) NOT NULL,title VARCHAR(255) NOT NULL DEFAULT ''
);
INSERT INTO categories(name,alias) VALUES('Admission tickets','admission-tickets') ON CONFLICT(alias) DO NOTHING;
INSERT INTO manufacturers(name) SELECT 'Collectiv Gallery' WHERE NOT EXISTS(SELECT 1 FROM manufacturers WHERE name='Collectiv Gallery');
INSERT INTO products(name,alias,short_description,description,price,audience,manufacturer_id,category_id)
 SELECT t.name,t.id,
 CASE t.id WHEN 'general' THEN 'Standard admission to the gallery.' WHEN 'concession' THEN 'Reduced admission for students and seniors.' ELSE 'Admission for children under 12, accompanied by an adult.' END,
 CASE t.id WHEN 'general' THEN 'One standard admission ticket for a two-hour gallery visit.' WHEN 'concession' THEN 'A reduced-price two-hour gallery visit for students and seniors.' ELSE 'A two-hour gallery visit for a child under 12. An accompanying non-child ticket is required for the same visit.' END,
 t.price,CASE WHEN t.id='child' THEN 'child' ELSE 'adult' END,
 (SELECT id FROM manufacturers WHERE name='Collectiv Gallery' ORDER BY id LIMIT 1),
 (SELECT id FROM categories WHERE alias='admission-tickets') FROM ticket_types t;
INSERT INTO product_properties(product_id,property_name,property_value) SELECT id,'visit_duration','120 minutes' FROM products;
INSERT INTO product_images(product_id,image,title) SELECT id,image,name FROM products;
ALTER TABLE order_items ADD COLUMN product_id BIGINT REFERENCES products(id) ON DELETE SET NULL;
CREATE TABLE ticket_carts (
 user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 items JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(items)='array'),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE artists (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,alias VARCHAR(255) NOT NULL UNIQUE,
 name VARCHAR(255) NOT NULL,description TEXT NOT NULL DEFAULT '',discipline VARCHAR(255) NOT NULL DEFAULT ''
);
COMMIT;
