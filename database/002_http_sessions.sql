CREATE TABLE IF NOT EXISTS http_sessions (
  sid VARCHAR NOT NULL PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS http_sessions_expire_idx ON http_sessions(expire);
