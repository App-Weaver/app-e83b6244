import { getSql } from "@/lib/db";

let schemaInitialized = false;

export async function ensureGameSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  if (schemaInitialized) return true;

  await sql`
    CREATE TABLE IF NOT EXISTS cc_profiles (
      user_id TEXT PRIMARY KEY,
      display_name TEXT,
      gender TEXT,
      career_points INT NOT NULL DEFAULT 0,
      games_played INT NOT NULL DEFAULT 0,
      best_score INT NOT NULL DEFAULT 0,
      best_streak INT NOT NULL DEFAULT 0,
      era_correct JSONB NOT NULL DEFAULT '{}'::jsonb,
      era_total JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    ALTER TABLE cc_profiles
    ADD COLUMN IF NOT EXISTS display_name TEXT
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS cc_runs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      daily_date TEXT,
      era_filter TEXT NOT NULL DEFAULT 'all',
      score INT NOT NULL,
      total_questions INT NOT NULL DEFAULT 20,
      rank_id TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT 'neutral',
      era_correct JSONB NOT NULL DEFAULT '{}'::jsonb,
      era_total JSONB NOT NULL DEFAULT '{}'::jsonb,
      answers_grid TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS cc_runs_user_created_idx
    ON cc_runs (user_id, created_at DESC)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS cc_runs_user_daily_idx
    ON cc_runs (user_id, daily_date)
    WHERE daily_date IS NOT NULL
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS cc_profiles_overall_rank_idx
    ON cc_profiles (career_points DESC, best_score DESC, games_played DESC)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS cc_runs_daily_leaderboard_idx
    ON cc_runs (daily_date, score DESC, created_at ASC)
    WHERE mode = 'daily' AND daily_date IS NOT NULL
  `;

  schemaInitialized = true;
  return true;
}
