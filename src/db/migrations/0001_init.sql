-- Our Memories — Initial PostgreSQL Schema
-- Safe to run once via `npm run db:migrate` (tracked in _migrations table).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users (strictly capped at 2 rows via trigger)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_drive_file_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION enforce_max_two_users()
RETURNS TRIGGER AS $$
DECLARE
  existing_count INTEGER;
BEGIN
  LOCK TABLE users IN EXCLUSIVE MODE;
  SELECT COUNT(*) INTO existing_count FROM users;
  IF existing_count >= 2 THEN
    RAISE EXCEPTION 'Our Memories allows strictly two authorized user accounts.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_max_two_users ON users;
CREATE TRIGGER trg_enforce_max_two_users
  BEFORE INSERT ON users
  FOR EACH ROW
  EXECUTE FUNCTION enforce_max_two_users();

-- 2. sessions
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  remember_me BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);

-- 3. albums
CREATE TABLE IF NOT EXISTS albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  cover_media_id UUID,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS albums_created_at_idx ON albums(created_at DESC);

-- 4. media
CREATE TABLE IF NOT EXISTS media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drive_file_id TEXT NOT NULL UNIQUE,
  drive_thumbnail_file_id TEXT,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'video')),
  width INTEGER,
  height INTEGER,
  duration_seconds DOUBLE PRECISION,
  captured_at TIMESTAMPTZ,
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
  storage_folder_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS media_active_type_created_idx ON media(deleted_at, media_type, created_at DESC);
CREATE INDEX IF NOT EXISTS media_album_id_idx ON media(album_id);
CREATE INDEX IF NOT EXISTS media_captured_at_idx ON media(captured_at DESC);
CREATE INDEX IF NOT EXISTS media_uploaded_by_idx ON media(uploaded_by);

-- Add cover FK once media exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'albums_cover_media_fk'
  ) THEN
    ALTER TABLE albums
      ADD CONSTRAINT albums_cover_media_fk
      FOREIGN KEY (cover_media_id) REFERENCES media(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 5. album_media (multi-album support; deleting album never deletes media)
CREATE TABLE IF NOT EXISTS album_media (
  album_id UUID NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (album_id, media_id)
);

CREATE INDEX IF NOT EXISTS album_media_media_id_idx ON album_media(media_id);

-- 6. favorites
CREATE TABLE IF NOT EXISTS favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS favorites_user_media_uidx ON favorites(user_id, media_id);
CREATE INDEX IF NOT EXISTS favorites_media_id_idx ON favorites(media_id);

-- 7. oauth_credentials (AES-256-GCM encrypted Google Drive tokens)
CREATE TABLE IF NOT EXISTS oauth_credentials (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'google_drive',
  account_email TEXT,
  encrypted_refresh_token TEXT NOT NULL,
  encrypted_access_token TEXT,
  access_token_expires_at TIMESTAMPTZ,
  scope TEXT,
  root_folder_id TEXT,
  photos_folder_id TEXT,
  videos_folder_id TEXT,
  albums_folder_id TEXT,
  thumbnails_folder_id TEXT,
  connected_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. upload_sessions (resumable Drive upload state with encrypted URIs)
CREATE TABLE IF NOT EXISTS upload_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size >= 0),
  media_type TEXT NOT NULL CHECK (media_type IN ('photo', 'video')),
  album_id UUID REFERENCES albums(id) ON DELETE SET NULL,
  storage_folder_id TEXT NOT NULL,
  captured_at TIMESTAMPTZ,
  width INTEGER,
  height INTEGER,
  duration_seconds DOUBLE PRECISION,
  encrypted_resumable_uri TEXT NOT NULL,
  bytes_uploaded BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'uploading', 'completed', 'failed', 'cancelled')),
  drive_file_id TEXT,
  media_id UUID REFERENCES media(id) ON DELETE SET NULL,
  error_message TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS upload_sessions_user_status_idx ON upload_sessions(user_id, status);

-- 9. auth_rate_limits (persistent brute-force protection)
CREATE TABLE IF NOT EXISTS auth_rate_limits (
  key TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

-- 10. special_dates (timeline milestones)
CREATE TABLE IF NOT EXISTS special_dates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  date DATE NOT NULL,
  note TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS special_dates_date_idx ON special_dates(date DESC);

-- 11. activity_logs (audit feed)
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx ON activity_logs(created_at DESC);
