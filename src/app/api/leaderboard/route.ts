import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import type {
  DailyLeaderboardEntry,
  LeaderboardResponse,
  OverallLeaderboardEntry,
} from "@/lib/leaderboard";
import { getCareerTier, type GenderChoice } from "@/lib/peerage";
import { getTodayDateKey } from "@/lib/questions";
import { ensureGameSchema } from "@/lib/schema";
import type { RunRecord } from "@/lib/storage";

const LEADERBOARD_LIMIT = 25;
const GUEST_ID_REGEX = /^guest:[a-zA-Z0-9_-]{8,64}$/;

function parseGender(value: unknown): GenderChoice {
  if (value === "male" || value === "female") return value;
  return "neutral";
}

function sanitizeDisplayName(value: unknown, fallback = "Scholar"): string {
  const raw = typeof value === "string" ? value.replace(/[\u0000-\u001F\u007F]/g, "").trim() : "";
  if (!raw || raw.includes("@")) return fallback;
  return raw.slice(0, 32);
}

function parseGuestId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return GUEST_ID_REGEX.test(trimmed) ? trimmed : null;
}

export async function GET(req: NextRequest) {
  const rawDate = req.nextUrl.searchParams.get("date")?.trim() ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayDateKey();
  const guestId = parseGuestId(req.nextUrl.searchParams.get("guestId"));

  const sql = getSql();
  if (!sql) {
    const empty: LeaderboardResponse = {
      dbConfigured: false,
      date,
      daily: [],
      overall: [],
      dailyTotalPlayers: 0,
      overallTotalPlayers: 0,
      currentUserDaily: null,
      currentUserOverall: null,
    };
    return NextResponse.json(empty, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    await ensureGameSchema();
    const session = await getServerSession();
    const currentUserIds = new Set(session ? getSessionUserIds(session) : []);
    if (!session && guestId) {
      currentUserIds.add(guestId);
    }

    // Top 25 Daily Chronicle players for `date` (each player's best run on that date)
    const dailyRows = await sql`
      WITH best_daily AS (
        SELECT DISTINCT ON (r.user_id)
          r.user_id,
          r.score,
          r.total_questions,
          r.rank_id,
          r.gender,
          r.created_at,
          COALESCE(NULLIF(TRIM(p.display_name), ''), 'Scholar') AS display_name
        FROM cc_runs r
        LEFT JOIN cc_profiles p ON p.user_id = r.user_id
        WHERE r.mode = 'daily'
          AND r.daily_date = ${date}
        ORDER BY r.user_id, r.score DESC, r.created_at ASC
      ),
      ranked_daily AS (
        SELECT
          user_id,
          display_name,
          score,
          total_questions,
          rank_id,
          gender,
          created_at,
          ROW_NUMBER() OVER (ORDER BY score DESC, created_at ASC) AS rank_num,
          COUNT(*) OVER () AS total_players
        FROM best_daily
      )
      SELECT *
      FROM ranked_daily
      WHERE rank_num <= ${LEADERBOARD_LIMIT}
         OR user_id = ANY(${Array.from(currentUserIds)})
      ORDER BY rank_num ASC
    `;

    // Top 25 Overall Peerage players by career_points
    const overallRows = await sql`
      WITH ranked_overall AS (
        SELECT
          user_id,
          COALESCE(NULLIF(TRIM(display_name), ''), 'Scholar') AS display_name,
          career_points,
          games_played,
          best_score,
          gender,
          ROW_NUMBER() OVER (
            ORDER BY career_points DESC, best_score DESC, games_played DESC, updated_at ASC
          ) AS rank_num,
          COUNT(*) OVER () AS total_players
        FROM cc_profiles
        WHERE career_points > 0 OR games_played > 0
      )
      SELECT *
      FROM ranked_overall
      WHERE rank_num <= ${LEADERBOARD_LIMIT}
         OR user_id = ANY(${Array.from(currentUserIds)})
      ORDER BY rank_num ASC
    `;

    const daily: DailyLeaderboardEntry[] = [];
    let currentUserDaily: DailyLeaderboardEntry | null = null;
    let dailyTotalPlayers = 0;

    for (const row of dailyRows) {
      dailyTotalPlayers = Math.max(dailyTotalPlayers, Number(row.total_players ?? 0));
      const rank = Number(row.rank_num ?? 0);
      const isCurrentUser = currentUserIds.has(String(row.user_id));
      const entry: DailyLeaderboardEntry = {
        rank,
        displayName: sanitizeDisplayName(row.display_name),
        score: Number(row.score ?? 0),
        totalQuestions: Number(row.total_questions ?? 20),
        rankId: String(row.rank_id ?? "villein"),
        gender: parseGender(row.gender),
        isCurrentUser,
        completedAt: row.created_at
          ? new Date(String(row.created_at)).toISOString()
          : new Date().toISOString(),
      };
      if (rank <= LEADERBOARD_LIMIT) {
        daily.push(entry);
      }
      if (isCurrentUser && !currentUserDaily) {
        currentUserDaily = entry;
      }
    }

    const overall: OverallLeaderboardEntry[] = [];
    let currentUserOverall: OverallLeaderboardEntry | null = null;
    let overallTotalPlayers = 0;

    for (const row of overallRows) {
      overallTotalPlayers = Math.max(overallTotalPlayers, Number(row.total_players ?? 0));
      const rank = Number(row.rank_num ?? 0);
      const careerPoints = Number(row.career_points ?? 0);
      const isCurrentUser = currentUserIds.has(String(row.user_id));
      const entry: OverallLeaderboardEntry = {
        rank,
        displayName: sanitizeDisplayName(row.display_name),
        careerPoints,
        gamesPlayed: Number(row.games_played ?? 0),
        bestScore: Number(row.best_score ?? 0),
        gender: parseGender(row.gender),
        tierId: getCareerTier(careerPoints).id,
        isCurrentUser,
      };
      if (rank <= LEADERBOARD_LIMIT) {
        overall.push(entry);
      }
      if (isCurrentUser && !currentUserOverall) {
        currentUserOverall = entry;
      }
    }

    const payload: LeaderboardResponse = {
      dbConfigured: true,
      date,
      daily,
      overall,
      dailyTotalPlayers,
      overallTotalPlayers,
      currentUserDaily,
      currentUserOverall,
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/leaderboard failed:", err);
    return NextResponse.json(
      { error: "Could not load leaderboard." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/**
 * Allows guests (without signing in) and signed-in users to post their display name,
 * overall peerage progress, and completed runs to the shared leaderboard.
 */
export async function POST(req: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ saved: false, dbConfigured: false });
  }

  try {
    const body = (await req.json()) as {
      guestId?: unknown;
      displayName?: unknown;
      gender?: unknown;
      careerPoints?: unknown;
      gamesPlayed?: unknown;
      bestScore?: unknown;
      bestStreak?: unknown;
      run?: Partial<RunRecord>;
    };

    const session = await getServerSession();
    const guestId = parseGuestId(body.guestId);
    const targetUserId = session?.user.id ?? guestId;

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Missing valid player identifier." },
        { status: 400 },
      );
    }

    await ensureGameSchema();

    const fallbackName = session?.user.name ? sanitizeDisplayName(session.user.name, "Scholar") : "Guest Scholar";
    const displayName = sanitizeDisplayName(body.displayName, fallbackName);
    const gender = parseGender(body.gender);
    const careerPoints = Math.min(100_000, Math.max(0, Math.floor(Number(body.careerPoints ?? 0) || 0)));
    const gamesPlayed = Math.min(10_000, Math.max(0, Math.floor(Number(body.gamesPlayed ?? 0) || 0)));
    const bestScore = Math.min(20, Math.max(0, Math.floor(Number(body.bestScore ?? 0) || 0)));
    const bestStreak = Math.min(20, Math.max(0, Math.floor(Number(body.bestStreak ?? 0) || 0)));

    await sql`
      INSERT INTO cc_profiles (
        user_id, display_name, gender, career_points, games_played, best_score, best_streak, updated_at
      )
      VALUES (
        ${targetUserId},
        ${displayName},
        ${gender},
        ${careerPoints},
        ${gamesPlayed},
        ${bestScore},
        ${bestStreak},
        NOW()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        gender = EXCLUDED.gender,
        career_points = GREATEST(cc_profiles.career_points, EXCLUDED.career_points),
        games_played = GREATEST(cc_profiles.games_played, EXCLUDED.games_played),
        best_score = GREATEST(cc_profiles.best_score, EXCLUDED.best_score),
        best_streak = GREATEST(cc_profiles.best_streak, EXCLUDED.best_streak),
        updated_at = NOW()
    `;

    // Keep any linked accounts for a signed-in user in sync with their chosen leaderboard name
    if (session) {
      const linkedIds = getSessionUserIds(session).filter((id) => id !== targetUserId);
      if (linkedIds.length > 0) {
        await sql`
          UPDATE cc_profiles
          SET display_name = ${displayName}, updated_at = NOW()
          WHERE user_id = ANY(${linkedIds})
        `;
      }
    }

    if (body.run && typeof body.run.id === "string" && body.run.id.trim()) {
      const r = body.run;
      const runId = body.run.id.trim().slice(0, 80);
      const runMode = r.mode === "daily" ? "daily" : "practice";
      const dailyDate =
        runMode === "daily" &&
        typeof r.dailyDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.dailyDate)
          ? r.dailyDate
          : null;
      const score = Math.min(20, Math.max(0, Math.floor(Number(r.score ?? 0) || 0)));
      const totalQuestions = Math.min(
        20,
        Math.max(1, Math.floor(Number(r.totalQuestions ?? 20) || 20)),
      );
      const rankId = typeof r.rankId === "string" ? r.rankId.slice(0, 32) : "villein";
      const runGender = parseGender(r.gender ?? gender);
      const answersGrid =
        typeof r.answersGrid === "string" ? r.answersGrid.replace(/[^01]/g, "").slice(0, 20) : "";

      await sql`
        INSERT INTO cc_runs (
          id, user_id, mode, daily_date, era_filter, score, total_questions, rank_id, gender, answers_grid
        )
        VALUES (
          ${runId},
          ${targetUserId},
          ${runMode},
          ${dailyDate},
          ${typeof r.eraFilter === "string" ? r.eraFilter.slice(0, 32) : "all"},
          ${score},
          ${totalQuestions},
          ${rankId},
          ${runGender},
          ${answersGrid}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }

    return NextResponse.json({ saved: true, dbConfigured: true, displayName });
  } catch (err) {
    console.error("POST /api/leaderboard failed:", err);
    return NextResponse.json({ error: "Could not submit leaderboard entry." }, { status: 500 });
  }
}
