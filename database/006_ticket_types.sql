CREATE TABLE IF NOT EXISTS ticket_types (
 id VARCHAR(20) PRIMARY KEY CHECK (id IN ('general','concession','child')),
 name VARCHAR(100) NOT NULL,
 price NUMERIC(10,2) NOT NULL CHECK (price >= 0)
);
INSERT INTO ticket_types(id,name,price) VALUES
 ('general','General',15),('concession','Students & Seniors',10),('child','Children under 12',0)
 ON CONFLICT(id) DO NOTHING;
