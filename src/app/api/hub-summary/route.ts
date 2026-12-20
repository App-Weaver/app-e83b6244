import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureGameSchema } from "@/lib/schema";
import { getPeerageById, getTitleForGender, type GenderChoice } from "@/lib/peerage";
import type { GameProgressReport } from "@/lib/hub-bridge";

/**
 * Standardized hub summary endpoint pulled by The Margin on launch, foreground,
 * sign-in, and game return so external browser play syncs into the native hub.
 */
export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { synced: false, reason: "unauthorized", reports: [] as GameProgressReport[] },
      { status: 401 },
    );
  }

  const rawDays = Number(req.nextUrl.searchParams.get("days") ?? 14);
  const days = Number.isFinite(rawDays) ? Math.min(60, Math.max(1, Math.floor(rawDays))) : 14;

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      synced: true,
      days,
      reports: [] as GameProgressReport[],
    });
  }

  try {
    await ensureGameSchema();
    const userIds = getSessionUserIds(session);

    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const rows = await sql`
      SELECT DISTINCT ON (daily_date)
        daily_date, score, total_questions, rank_id, gender, created_at
      FROM cc_runs
      WHERE user_id = ANY(${userIds})
        AND mode = 'daily'
        AND daily_date IS NOT NULL
        AND daily_date >= ${cutoff}
      ORDER BY daily_date DESC, score DESC, created_at DESC
    `;

    const reports: GameProgressReport[] = rows.map((row) => {
      const score = Number(row.score ?? 0);
      const total = Number(row.total_questions ?? 20);
      const gender: GenderChoice =
        row.gender === "male" || row.gender === "female" ? row.gender : "neutral";
      const tier = getPeerageById(String(row.rank_id ?? "villein"));
      const title = getTitleForGender(tier, gender);
      return {
        date: String(row.daily_date),
        status: "solved",
        summaryNote: `${score}/${total} — ${title}`,
        metrics: {
          score,
          medal: title,
        },
        updatedAt: row.created_at
          ? new Date(String(row.created_at)).toISOString()
          : new Date().toISOString(),
      };
    });

    return NextResponse.json({
      synced: true,
      days,
      reports,
    });
  } catch (err) {
    console.error("GET /api/hub-summary failed:", err);
    return NextResponse.json({
      synced: false,
      days,
      reports: [] as GameProgressReport[],
    });
  }
}
