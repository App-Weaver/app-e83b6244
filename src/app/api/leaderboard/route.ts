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

const LEADERBOARD_LIMIT = 25;

function parseGender(value: unknown): GenderChoice {
  if (value === "male" || value === "female") return value;
  return "neutral";
}

function sanitizeDisplayName(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.includes("@")) return "Scholar";
  return raw.slice(0, 40);
}

export async function GET(req: NextRequest) {
  const rawDate = req.nextUrl.searchParams.get("date")?.trim() ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayDateKey();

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
