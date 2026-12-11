BEGIN;
-- Legacy tables are superseded by ticket_carts, products and http_sessions.
-- Do not use CASCADE: unexpected dependencies must stop the migration.
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS ticket_types;
DROP TABLE IF EXISTS user_sessions;
COMMIT;
