"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { hasHubApiBackend } from "@/lib/hub-bridge";
import type { LeaderboardResponse } from "@/lib/leaderboard";
import {
  getCareerTier,
  getPeerageById,
  getTitleForGender,
  type GenderChoice,
} from "@/lib/peerage";
import { getDailyEditionNumber, getTodayDateKey } from "@/lib/questions";
import { playTapSound } from "@/lib/sound";
import type { PlayerProgress } from "@/lib/storage";
import { CrestBadge } from "./crest-badge";

export type LeaderboardTab = "daily" | "overall";

interface LeaderboardModalProps {
  open: boolean;
  initialTab?: LeaderboardTab;
  onClose: () => void;
  isSignedIn: boolean;
  authConfigured: boolean;
  progress: PlayerProgress;
  gender: GenderChoice;
  muted: boolean;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2025, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

function rankBadgeStyle(rank: number): string {
  if (rank === 1) return "bg-amber-400/25 text-amber-900 ring-1 ring-amber-500/60";
  if (rank === 2) return "bg-slate-300/35 text-slate-800 ring-1 ring-slate-400/60";
  if (rank === 3) return "bg-orange-300/30 text-orange-900 ring-1 ring-orange-400/60";
  return "bg-surface-muted text-foreground-muted";
}

export function LeaderboardModal(props: LeaderboardModalProps) {
  if (!props.open) return null;
  return <LeaderboardModalContent {...props} />;
}

function LeaderboardModalContent({
  initialTab = "daily",
  onClose,
  isSignedIn,
  authConfigured,
  progress,
  gender,
  muted,
}: LeaderboardModalProps) {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const minDateKey = useMemo(() => shiftDateKey(todayKey, -6), [todayKey]);

  const [tab, setTab] = useState<LeaderboardTab>(initialTab);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(() => hasHubApiBackend());
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = useCallback(() => {
    setLoading(hasHubApiBackend());
    setError(null);
    setRefreshNonce((n) => n + 1);
  }, []);

  const handleChangeDate = useCallback((delta: number) => {
    setLoading(hasHubApiBackend());
    setError(null);
    setSelectedDate((d) => shiftDateKey(d, delta));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!hasHubApiBackend()) {
      const timer = window.setTimeout(() => {
        if (cancelled) return;
        setData({
          dbConfigured: false,
          date: selectedDate,
          daily: [],
          overall: [],
          dailyTotalPlayers: 0,
          overallTotalPlayers: 0,
          currentUserDaily: null,
          currentUserOverall: null,
        });
        setLoading(false);
        setError(null);
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    void fetch(`/api/leaderboard?date=${encodeURIComponent(selectedDate)}`, {
      cache: "no-store",
    })
      .then((res) => {
        if (!res.ok) throw new Error("Could not load standings.");
        return res.json() as Promise<LeaderboardResponse>;
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Could not load the Royal Roll right now. Try refreshing.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, refreshNonce]);

  const edition = getDailyEditionNumber(selectedDate);
  const isToday = selectedDate === todayKey;
  const canGoBack = selectedDate > minDateKey;
  const canGoForward = selectedDate < todayKey;

  const localCareerTier = getCareerTier(progress.careerPoints);
  const localCareerTitle = getTitleForGender(localCareerTier, gender);
  const localDailyRun = progress.recentRuns.find(
    (r) => r.mode === "daily" && r.dailyDate === selectedDate,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-3 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Royal Leaderboard"
      onClick={onClose}
    >
      <div
        className="animate-card-enter flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/70 px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
              Royal Roll of Honour
            </p>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Leaderboard
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                playTapSound(muted);
                handleRefresh();
              }}
              disabled={loading}
              aria-label="Refresh leaderboard"
              className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface text-sm text-foreground-muted hover:text-foreground disabled:opacity-50"
            >
              ↻
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboard"
              className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface text-foreground-muted hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="border-b border-border-subtle bg-surface px-5 py-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface-muted p-1">
            {(
              [
                { id: "daily", label: "Daily Quiz" },
                { id: "overall", label: "Overall Rank" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    playTapSound(muted);
                    setTab(item.id);
                  }}
                  className={`tactile-btn min-h-[40px] rounded-lg text-xs font-bold ${
                    active
                      ? "bg-primary text-white shadow-xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {tab === "daily" && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canGoBack || loading}
                onClick={() => {
                  playTapSound(muted);
                  handleChangeDate(-1);
                }}
                aria-label="Previous day"
                className="tactile-btn inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-background text-sm font-bold text-foreground disabled:opacity-35"
              >
                ←
              </button>
              <div className="text-center">
                <p className="text-xs font-bold text-foreground">
                  {isToday ? `Today • Daily #${edition}` : `Daily #${edition}`}
                </p>
                <p className="font-mono text-[11px] text-foreground-muted">{selectedDate}</p>
              </div>
              <button
                type="button"
                disabled={!canGoForward || loading}
                onClick={() => {
                  playTapSound(muted);
                  handleChangeDate(1);
                }}
                aria-label="Next day"
                className="tactile-btn inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-background text-sm font-bold text-foreground disabled:opacity-35"
              >
                →
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {/* Your Standing Banner */}
          <div className="rounded-xl border border-gold/45 bg-gold-soft/45 px-3.5 py-2.5">
            {isSignedIn ? (
              tab === "daily" ? (
                data?.currentUserDaily ? (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                        Your Daily Standing
                      </p>
                      <p className="text-sm font-bold text-foreground">
                        #{data.currentUserDaily.rank} of {data.dailyTotalPlayers}{" "}
                        <span className="font-normal text-foreground-muted">
                          •{" "}
                          {getTitleForGender(
                            getPeerageById(data.currentUserDaily.rankId),
                            data.currentUserDaily.gender,
                          )}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-base font-extrabold text-primary">
                      {data.currentUserDaily.score}/{data.currentUserDaily.totalQuestions}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-amber-950">
                    {isToday
                      ? "Complete today's Daily Chronicle to claim your place on this board."
                      : `You did not record a Daily Chronicle score on ${selectedDate}.`}
                  </p>
                )
              ) : data?.currentUserOverall ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                      Your Overall Standing
                    </p>
                    <p className="text-sm font-bold text-foreground">
                      #{data.currentUserOverall.rank} of {data.overallTotalPlayers}{" "}
                      <span className="font-normal text-foreground-muted">
                        •{" "}
                        {getTitleForGender(
                          getPeerageById(data.currentUserOverall.tierId),
                          data.currentUserOverall.gender,
                        )}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-primary">
                    {data.currentUserOverall.careerPoints} pts
                  </span>
                </div>
              ) : (
                <p className="text-xs font-medium text-amber-950">
                  Finish a game while signed in to appear on the Overall Peerage leaderboard.
                </p>
              )
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                    Playing as Guest
                  </p>
                  <p className="truncate text-xs text-amber-950">
                    {tab === "daily" && localDailyRun
                      ? `Local daily: ${localDailyRun.score}/${localDailyRun.totalQuestions}`
                      : `Local rank: ${localCareerTitle} (${progress.careerPoints} pts)`}
                  </p>
                </div>
                {authConfigured && (
                  <Link
                    href="/auth"
                    onClick={onClose}
                    className="tactile-btn inline-flex min-h-[36px] shrink-0 items-center rounded-lg bg-primary px-3 text-xs font-bold text-white hover:bg-primary-dark"
                  >
                    Sign in
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Loading / Error / Unconfigured / List */}
          {loading ? (
            <div className="space-y-2 py-2" aria-busy="true">
              {[0, 1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-14 animate-pulse rounded-xl border border-border-subtle/60 bg-surface-muted/60"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-crimson/25 bg-crimson/[0.05] p-4 text-center">
              <p className="text-sm font-medium text-crimson">{error}</p>
            </div>
          ) : data && !data.dbConfigured ? (
            <div className="rounded-xl border border-border-subtle bg-background/70 p-4 text-center">
              <p className="font-display text-base font-bold text-foreground">
                Global Standings Not Connected
              </p>
              <p className="mt-1 text-xs leading-relaxed text-foreground-muted">
                Connect a Neon Postgres database (<code className="font-mono">DATABASE_URL</code>) to
                enable shared Daily Quiz and Overall Peerage leaderboards. Your local progress is
                still saved on this device.
              </p>
            </div>
          ) : tab === "daily" ? (
            data && data.daily.length > 0 ? (
              <div className="space-y-2">
                {data.daily.map((entry) => {
                  const tier = getPeerageById(entry.rankId);
                  const title = getTitleForGender(tier, entry.gender);
                  return (
                    <div
                      key={`${entry.rank}-${entry.displayName}-${entry.completedAt}`}
                      className={`animate-notice-in flex items-center gap-3 rounded-xl border p-3 ${
                        entry.isCurrentUser
                          ? "border-primary bg-primary/[0.06] shadow-xs"
                          : "border-border-subtle bg-surface"
                      }`}
                    >
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold ${rankBadgeStyle(
                          entry.rank,
                        )}`}
                      >
                        {entry.rank}
                      </span>
                      <CrestBadge tier={tier} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-foreground">
                            {entry.displayName}
                          </p>
                          {entry.isCurrentUser && (
                            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">
                              You
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-foreground-muted">{title}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-base font-extrabold text-foreground">
                          {entry.score}
                          <span className="text-xs font-semibold text-foreground-muted">
                            /{entry.totalQuestions}
                          </span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-border-subtle bg-background/70 p-6 text-center">
                <p className="font-display text-lg font-bold text-foreground">
                  No entries yet for {selectedDate}
                </p>
                <p className="mt-1 text-xs text-foreground-muted">
                  Be the first scholar to complete Daily Chronicle #{edition} and take the crown!
                </p>
              </div>
            )
          ) : data && data.overall.length > 0 ? (
            <div className="space-y-2">
              {data.overall.map((entry) => {
                const tier = getPeerageById(entry.tierId);
                const title = getTitleForGender(tier, entry.gender);
                return (
                  <div
                    key={`${entry.rank}-${entry.displayName}-${entry.careerPoints}`}
                    className={`animate-notice-in flex items-center gap-3 rounded-xl border p-3 ${
                      entry.isCurrentUser
                        ? "border-primary bg-primary/[0.06] shadow-xs"
                        : "border-border-subtle bg-surface"
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold ${rankBadgeStyle(
                        entry.rank,
                      )}`}
                    >
                      {entry.rank}
                    </span>
                    <CrestBadge tier={tier} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-foreground">
                          {entry.displayName}
                        </p>
                        {entry.isCurrentUser && (
                          <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">
                            You
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-foreground-muted">
                        {title} • Best {entry.bestScore}/20 • {entry.gamesPlayed}{" "}
                        {entry.gamesPlayed === 1 ? "game" : "games"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-sm font-extrabold text-primary">
                        {entry.careerPoints}
                      </p>
                      <p className="text-[10px] font-medium text-foreground-muted">Crown pts</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-border-subtle bg-background/70 p-6 text-center">
              <p className="font-display text-lg font-bold text-foreground">
                The Peerage Roll awaits
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Sign in and complete a trivia game to claim your place in the Overall Peerage ranks.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
