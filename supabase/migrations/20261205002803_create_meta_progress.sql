/*
# Create meta_progress table (single-tenant, no auth)

1. New Tables
- `meta_progress`
  - `id` (integer, primary key) — singleton row, always 1
  - `maps_completed` (integer) — total maps finished; unlocks permanent powers
  - `permanent_powers` (jsonb) — array of earned permanent power ids
  - `total_kills` (integer) — lifetime kill counter
  - `best_survival_seconds` (integer) — personal best survival time
  - `updated_at` (timestamptz) — last write time
2. Security
- Enable RLS on `meta_progress`.
- Grant SELECT, INSERT, UPDATE to `anon` + `authenticated` (single-tenant, no sign-in).
- Policies allow anon + authenticated full CRUD on the single row because this is
  intentionally shared, non-sensitive progression data for a local game.
3. Notes
- The frontend upserts row id=1 after each map completion / game over.
*/

CREATE TABLE IF NOT EXISTS meta_progress (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  maps_completed integer NOT NULL DEFAULT 0,
  permanent_powers jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_kills integer NOT NULL DEFAULT 0,
  best_survival_seconds integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE meta_progress ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON meta_progress TO anon, authenticated;

DROP POLICY IF EXISTS "public_read_meta_progress" ON meta_progress;
CREATE POLICY "public_read_meta_progress"
ON meta_progress FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "public_insert_meta_progress" ON meta_progress;
CREATE POLICY "public_insert_meta_progress"
ON meta_progress FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "public_update_meta_progress" ON meta_progress;
CREATE POLICY "public_update_meta_progress"
ON meta_progress FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);
