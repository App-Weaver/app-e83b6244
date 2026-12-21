import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureGameSchema } from "@/lib/schema";
import {
  emptyEraCounts,
  type EraCountMap,
  type PlayerProgress,
  type RunRecord,
} from "@/lib/storage";
import type { GenderChoice } from "@/lib/peerage";
import type { EraId } from "@/lib/questions";

function parseGender(value: unknown): GenderChoice | null {
  if (value === "male" || value === "female" || value === "neutral") return value;
  return null;
}

function parseEraMap(value: unknown): EraCountMap {
  const base = emptyEraCounts();
  if (!value || typeof value !== "object") return base;
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(base) as EraId[]) {
    if (typeof obj[key] === "number" && Number.isFinite(obj[key])) {
      base[key] = Math.max(0, Math.floor(obj[key] as number));
    }
  }
  return base;
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, progress: null }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ authenticated: true, dbConfigured: false, progress: null });
  }

  try {
    await ensureGameSchema();
    const userIds = getSessionUserIds(session);

    const profileRows = await sql`
      SELECT user_id, display_name, gender, career_points, games_played, best_score, best_streak, era_correct, era_total, updated_at
      FROM cc_profiles
      WHERE user_id = ANY(${userIds})
      ORDER BY updated_at DESC
    `;

    const runRows = await sql`
      SELECT id, mode, daily_date, era_filter, score, total_questions, rank_id, gender, era_correct, era_total, answers_grid, created_at
      FROM cc_runs
      WHERE user_id = ANY(${userIds})
      ORDER BY created_at DESC
      LIMIT 30
    `;

    const dailyDateRows = await sql`
      SELECT DISTINCT daily_date
      FROM cc_runs
      WHERE user_id = ANY(${userIds})
        AND mode = 'daily'
        AND daily_date IS NOT NULL
      ORDER BY daily_date ASC
    `;

    let gender: GenderChoice | null = null;
    let displayName = "";
    let careerPoints = 0;
    let gamesPlayed = 0;
    let bestScore = 0;
    let bestStreak = 0;
    const eraCorrect = emptyEraCounts();
    const eraTotal = emptyEraCounts();
    let updatedAt = new Date().toISOString();

    for (const row of profileRows) {
      if (!gender) gender = parseGender(row.gender);
      if (!displayName && typeof row.display_name === "string" && row.display_name.trim()) {
        displayName = row.display_name.trim().slice(0, 32);
      }
      careerPoints = Math.max(careerPoints, Number(row.career_points ?? 0));
      gamesPlayed = Math.max(gamesPlayed, Number(row.games_played ?? 0));
      bestScore = Math.max(bestScore, Number(row.best_score ?? 0));
      bestStreak = Math.max(bestStreak, Number(row.best_streak ?? 0));
      const rc = parseEraMap(row.era_correct);
      const rt = parseEraMap(row.era_total);
      for (const k of Object.keys(eraCorrect) as EraId[]) {
        eraCorrect[k] = Math.max(eraCorrect[k], rc[k]);
        eraTotal[k] = Math.max(eraTotal[k], rt[k]);
      }
      if (row.updated_at) {
        updatedAt = new Date(String(row.updated_at)).toISOString();
      }
    }

    const recentRuns: RunRecord[] = runRows.map((row) => ({
      id: String(row.id),
      mode: row.mode === "daily" ? "daily" : "practice",
      dailyDate: row.daily_date ? String(row.daily_date) : null,
      eraFilter: (row.era_filter as EraId | "all") || "all",
      score: Number(row.score ?? 0),
      totalQuestions: Number(row.total_questions ?? 20),
      rankId: String(row.rank_id ?? "villein"),
      gender: parseGender(row.gender) ?? "neutral",
      eraCorrect: parseEraMap(row.era_correct),
      eraTotal: parseEraMap(row.era_total),
      answersGrid: String(row.answers_grid ?? ""),
      createdAt: row.created_at
        ? new Date(String(row.created_at)).toISOString()
        : new Date().toISOString(),
    }));

    const dailyDaysCompleted = dailyDateRows
      .map((r) => (r.daily_date ? String(r.daily_date) : ""))
      .filter(Boolean);

    const progress: PlayerProgress = {
      gender,
      displayName,
      careerPoints,
      gamesPlayed,
      dailyDaysCompleted,
      bestScore,
      bestStreak,
      eraCorrect,
      eraTotal,
      recentRuns,
      updatedAt,
    };

    return NextResponse.json({ authenticated: true, dbConfigured: true, progress });
  } catch (err) {
    console.error("GET /api/progress failed:", err);
    return NextResponse.json({ error: "Could not load progress." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, dbConfigured: false });
  }

  try {
    const body = (await req.json()) as {
      displayName?: unknown;
      gender?: unknown;
      careerPoints?: unknown;
      gamesPlayed?: unknown;
      bestScore?: unknown;
      bestStreak?: unknown;
      eraCorrect?: unknown;
      eraTotal?: unknown;
      run?: Partial<RunRecord>;
    };

    await ensureGameSchema();
    const userId = session.user.id;
    const rawCustomName =
      typeof body.displayName === "string"
        ? body.displayName.replace(/[\u0000-\u001F\u007F]/g, "").trim()
        : "";
    const hasCustomName = Boolean(rawCustomName && !rawCustomName.includes("@"));
    const rawAuthName = (session.user.name ?? "").trim();
    const defaultDisplayName =
      rawAuthName && !rawAuthName.includes("@") ? rawAuthName.slice(0, 32) : "Scholar";
    const safeDisplayName = hasCustomName ? rawCustomName.slice(0, 32) : defaultDisplayName;
    const gender = parseGender(body.gender);
    const careerPoints = Math.max(0, Math.floor(Number(body.careerPoints ?? 0) || 0));
    const gamesPlayed = Math.max(0, Math.floor(Number(body.gamesPlayed ?? 0) || 0));
    const bestScore = Math.min(20, Math.max(0, Math.floor(Number(body.bestScore ?? 0) || 0)));
    const bestStreak = Math.min(20, Math.max(0, Math.floor(Number(body.bestStreak ?? 0) || 0)));
    const eraCorrect = parseEraMap(body.eraCorrect);
    const eraTotal = parseEraMap(body.eraTotal);

    await sql`
      INSERT INTO cc_profiles (
        user_id, display_name, gender, career_points, games_played, best_score, best_streak, era_correct, era_total, updated_at
      )
      VALUES (
        ${userId},
        ${safeDisplayName},
        ${gender},
        ${careerPoints},
        ${gamesPlayed},
        ${bestScore},
        ${bestStreak},
        ${JSON.stringify(eraCorrect)}::jsonb,
        ${JSON.stringify(eraTotal)}::jsonb,
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        display_name = CASE
          WHEN ${hasCustomName} THEN EXCLUDED.display_name
          ELSE COALESCE(NULLIF(TRIM(cc_profiles.display_name), ''), EXCLUDED.display_name)
        END,
        gender = COALESCE(EXCLUDED.gender, cc_profiles.gender),
        career_points = GREATEST(cc_profiles.career_points, EXCLUDED.career_points),
        games_played = GREATEST(cc_profiles.games_played, EXCLUDED.games_played),
        best_score = GREATEST(cc_profiles.best_score, EXCLUDED.best_score),
        best_streak = GREATEST(cc_profiles.best_streak, EXCLUDED.best_streak),
        era_correct = EXCLUDED.era_correct,
        era_total = EXCLUDED.era_total,
        updated_at = NOW()
    `;

    if (body.run && typeof body.run.id === "string" && body.run.id.trim()) {
      const r = body.run;
      const runId = body.run.id.trim().slice(0, 80);
      const runMode = r.mode === "daily" ? "daily" : "practice";
      const dailyDate =
        runMode === "daily" && typeof r.dailyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.dailyDate)
          ? r.dailyDate
          : null;
      const score = Math.min(20, Math.max(0, Math.floor(Number(r.score ?? 0) || 0)));
      const totalQuestions = Math.min(20, Math.max(1, Math.floor(Number(r.totalQuestions ?? 20) || 20)));
      const rankId = typeof r.rankId === "string" ? r.rankId.slice(0, 32) : "villein";
      const runGender = parseGender(r.gender) ?? gender ?? "neutral";
      const answersGrid =
        typeof r.answersGrid === "string" ? r.answersGrid.replace(/[^01]/g, "").slice(0, 20) : "";

      await sql`
        INSERT INTO cc_runs (
          id, user_id, mode, daily_date, era_filter, score, total_questions, rank_id, gender, era_correct, era_total, answers_grid
        )
        VALUES (
          ${runId},
          ${userId},
          ${runMode},
          ${dailyDate},
          ${typeof r.eraFilter === "string" ? r.eraFilter.slice(0, 32) : "all"},
          ${score},
          ${totalQuestions},
          ${rankId},
          ${runGender},
          ${JSON.stringify(parseEraMap(r.eraCorrect))}::jsonb,
          ${JSON.stringify(parseEraMap(r.eraTotal))}::jsonb,
          ${answersGrid}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }

    return NextResponse.json({ saved: true, dbConfigured: true });
  } catch (err) {
    console.error("POST /api/progress failed:", err);
    return NextResponse.json({ error: "Could not save progress." }, { status: 500 });
  }
}
