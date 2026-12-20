"use client";

import { useState } from "react";
import {
  getAddressForGender,
  getCareerTier,
  getGameTier,
  getNextCareerTier,
  getTitleForGender,
  type GenderChoice,
  type PeerageTier,
} from "@/lib/peerage";
import { ERA_LIST, type EraId } from "@/lib/questions";
import type { GameMode, PlayerProgress } from "@/lib/storage";
import { CrestBadge } from "./crest-badge";
import type { AnsweredEntry } from "./play-view";

interface ResultsViewProps {
  mode: GameMode;
  dailyEdition?: number;
  dailyDate?: string;
  isArchiveDaily?: boolean;
  entries: AnsweredEntry[];
  bestStreak: number;
  gender: GenderChoice;
  progress: PlayerProgress;
  promotedFrom: PeerageTier | null;
  onPlayAgain: () => void;
  onPlayOtherMode: () => void;
  onHome: () => void;
  onOpenPeerage: () => void;
  onOpenLeaderboard: (tab: "daily" | "overall", dateKey?: string) => void;
  onOpenArchive: () => void;
}

export function ResultsView({
  mode,
  dailyEdition,
  dailyDate,
  isArchiveDaily = false,
  entries,
  bestStreak,
  gender,
  progress,
  promotedFrom,
  onPlayAgain,
  onPlayOtherMode,
  onHome,
  onOpenPeerage,
  onOpenLeaderboard,
  onOpenArchive,
}: ResultsViewProps) {
  const [copied, setCopied] = useState(false);

  const score = entries.filter((e) => e.correct).length;
  const total = entries.length;
  const gameTier = getGameTier(score);
  const gameTitle = getTitleForGender(gameTier, gender);
  const gameAddress = getAddressForGender(gameTier, gender);

  const careerTier = getCareerTier(progress.careerPoints);
  const careerTitle = getTitleForGender(careerTier, gender);
  const nextTier = getNextCareerTier(progress.careerPoints);
  const nextTitle = nextTier ? getTitleForGender(nextTier, gender) : null;

  const progressPct = nextTier
    ? Math.min(
        100,
        Math.round(
          ((progress.careerPoints - careerTier.careerPointsRequired) /
            Math.max(1, nextTier.careerPointsRequired - careerTier.careerPointsRequired)) *
            100,
        ),
      )
    : 100;
  const ptsToNext = nextTier ? Math.max(0, nextTier.careerPointsRequired - progress.careerPoints) : 0;

  // Per-era breakdown for this run
  const eraBreakdown = ERA_LIST.map((era) => {
    const eraEntries = entries.filter((e) => e.question.era === era.id);
    const correct = eraEntries.filter((e) => e.correct).length;
    return { era, correct, total: eraEntries.length };
  }).filter((item) => item.total > 0);

  // Identify weakest era (readable counter-strategy for next run)
  const weakestEra =
    eraBreakdown
      .filter((e) => e.correct < e.total)
      .sort((a, b) => a.correct / a.total - b.correct / b.total)[0] ?? null;

  async function handleShare() {
    const rows = [
      entries.slice(0, 10).map((e) => (e.correct ? "🟩" : "🟥")).join(""),
      entries.slice(10, 20).map((e) => (e.correct ? "🟩" : "🟥")).join(""),
    ].filter(Boolean);

    const header =
      mode === "daily"
        ? `Crown & Chronicle — Daily #${dailyEdition ?? ""}`
        : "Crown & Chronicle — Practice";
    const text = [
      header,
      `${score}/${total} • ${gameTitle} (${gameAddress})`,
      ...rows,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col px-4 pt-4 pb-6">
      {/* Top Bar */}
      <header className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onHome}
          className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground-muted hover:text-foreground"
        >
          ← Home
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenLeaderboard(mode === "daily" ? "daily" : "overall", dailyDate)}
            className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground hover:border-primary/40"
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-primary hover:border-primary/40"
          >
            {copied ? "✓ Copied" : "Share"}
          </button>
        </div>
      </header>

      {/* Main Distinction Card */}
      <section className="animate-card-enter mb-3 rounded-2xl border border-border-subtle bg-surface p-5 text-center shadow-xs">
        <p className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          {mode === "daily"
            ? isArchiveDaily
              ? `Archive • Daily #${dailyEdition ?? ""} (${dailyDate ?? ""})`
              : `Daily Chronicle #${dailyEdition ?? ""}`
            : "Practice Chronicle"}
        </p>

        <div className="mt-3 flex justify-center">
          <CrestBadge tier={gameTier} size="lg" />
        </div>

        <p className="mt-2 font-mono text-4xl font-extrabold tracking-tight text-foreground">
          {score}
          <span className="text-xl font-semibold text-foreground-muted">/{total}</span>
        </p>

        <h1 className="font-display mt-1 text-2xl font-bold text-foreground">
          {gameTitle}
        </h1>
        <p className="mt-0.5 text-xs font-medium text-foreground-muted">
          Styled &ldquo;{gameAddress}&rdquo; • Best streak: {bestStreak}
        </p>

        {/* 20-square visual grid */}
        <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label="Answer grid">
          {entries.map((entry, idx) => (
            <span
              key={`${entry.question.id}-${idx}`}
              title={`Q${idx + 1}: ${entry.correct ? "Correct" : "Missed"}`}
              className={`h-3.5 w-3.5 rounded-[4px] ${
                entry.correct ? "bg-emerald" : "bg-crimson/80"
              }`}
            />
          ))}
        </div>
      </section>

      {/* Rank-Up Banner (if promoted) */}
      {promotedFrom && (
        <section className="animate-pop-in mb-3 rounded-2xl border border-gold/60 bg-gold-soft/80 px-4 py-3 text-center">
          <p className="text-[11px] font-bold tracking-[0.14em] text-amber-900 uppercase">
            Royal Elevation!
          </p>
          <p className="font-display text-lg font-bold text-amber-950">
            Promoted to {careerTitle}
          </p>
        </section>
      )}

      {/* Unfinished Momentum: Single Closest Upcoming Peerage Milestone */}
      <button
        type="button"
        onClick={onOpenPeerage}
        className="tactile-btn animate-card-enter mb-3 w-full rounded-2xl border border-border-subtle bg-surface p-4 text-left shadow-xs hover:border-primary/40"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold tracking-wider text-foreground-muted uppercase">
              Career Peerage • {careerTitle}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">
              {nextTitle
                ? `${ptsToNext} Crown ${ptsToNext === 1 ? "pt" : "pts"} to ${nextTitle}`
                : "Highest rank of the Realm achieved!"}
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-primary">
            {progress.careerPoints} pts →
          </span>
        </div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </button>

      {/* Era Breakdown & Learning Signal */}
      <section className="animate-card-enter mb-4 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-bold tracking-wider text-foreground-muted uppercase">
            Era Breakdown
          </h2>
          {weakestEra && (
            <span className="text-[11px] font-medium text-crimson">
              Focus next: {weakestEra.era.shortLabel}
            </span>
          )}
        </div>
        <div className="space-y-2">
          {eraBreakdown.map(({ era, correct, total: eraTotal }) => {
            const pct = Math.round((correct / eraTotal) * 100);
            return (
              <div key={era.id as EraId} className="flex items-center gap-2.5">
                <span
                  className={`w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold ${era.badgeBg} ${era.badgeText}`}
                >
                  {era.shortLabel}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: era.accentHex }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-xs font-semibold text-foreground">
                  {correct}/{eraTotal}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="flex-1" />

      {/* Bottom Thumb Zone: 1-Tap Instant Play Again */}
      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={onPlayAgain}
          className="tactile-btn flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-bold text-white shadow-md hover:bg-primary-dark"
        >
          <span>{mode === "daily" ? "Play Practice Game (20 Qs)" : "Play Again (20 Qs)"}</span>
          <span aria-hidden="true">→</span>
        </button>

        {mode === "daily" ? (
          <button
            type="button"
            onClick={onOpenArchive}
            className="tactile-btn flex min-h-[46px] w-full items-center justify-center rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:border-primary/40"
          >
            Browse Daily Archive
          </button>
        ) : (
          <button
            type="button"
            onClick={onPlayOtherMode}
            className="tactile-btn flex min-h-[46px] w-full items-center justify-center rounded-xl border border-border-subtle bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:border-primary/40"
          >
            Play Today&apos;s Daily Chronicle
          </button>
        )}
      </div>
    </div>
  );
}
