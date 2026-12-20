"use client";

import { useMemo } from "react";
import {
  getPeerageById,
  getTitleForGender,
  type GenderChoice,
} from "@/lib/peerage";
import {
  ARCHIVE_DAYS_COUNT,
  formatArchiveDateLabel,
  getDailyEditionNumber,
  getRecentArchiveDates,
} from "@/lib/questions";
import { playTapSound } from "@/lib/sound";
import type { PlayerProgress, RunRecord } from "@/lib/storage";
import { CrestBadge } from "./crest-badge";

interface ArchiveModalProps {
  open: boolean;
  onClose: () => void;
  todayKey: string;
  progress: PlayerProgress;
  gender: GenderChoice;
  muted: boolean;
  onSelectDate: (dateKey: string) => void;
}

export function ArchiveModal({
  open,
  onClose,
  todayKey,
  progress,
  gender,
  muted,
  onSelectDate,
}: ArchiveModalProps) {
  const archiveDates = useMemo(
    () => getRecentArchiveDates(todayKey, ARCHIVE_DAYS_COUNT),
    [todayKey],
  );

  // Map dateKey -> best recorded daily run
  const bestRunByDate = useMemo(() => {
    const map = new Map<string, RunRecord>();
    for (const run of progress.recentRuns) {
      if (run.mode !== "daily" || !run.dailyDate) continue;
      const existing = map.get(run.dailyDate);
      if (!existing || run.score > existing.score) {
        map.set(run.dailyDate, run);
      }
    }
    return map;
  }, [progress.recentRuns]);

  const completedSet = useMemo(
    () => new Set(progress.dailyDaysCompleted),
    [progress.dailyDaysCompleted],
  );

  const completedArchiveCount = useMemo(
    () => archiveDates.filter((d) => completedSet.has(d)).length,
    [archiveDates, completedSet],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-3 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Chronicle Archive"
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
              Previous Daily Chronicles
            </p>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Daily Archive
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close archive"
            className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface text-foreground-muted hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {/* Summary strip */}
        <div className="flex items-center justify-between border-b border-border-subtle bg-background/60 px-5 py-2.5 text-xs">
          <span className="font-medium text-foreground-muted">
            Each day features a unique 20-question Western history slate.
          </span>
          <span className="ml-2 shrink-0 font-mono font-bold text-primary">
            {completedArchiveCount}/{archiveDates.length} done
          </span>
        </div>

        {/* Scrollable list of previous days */}
        <div className="flex-1 space-y-2 overflow-y-auto px-5 py-4">
          {archiveDates.map((dateKey) => {
            const edition = getDailyEditionNumber(dateKey);
            const label = formatArchiveDateLabel(dateKey, todayKey);
            const bestRun = bestRunByDate.get(dateKey);
            const isCompleted = completedSet.has(dateKey) || Boolean(bestRun);
            const tier = bestRun ? getPeerageById(bestRun.rankId) : null;
            const title = tier ? getTitleForGender(tier, gender) : null;

            return (
              <div
                key={dateKey}
                className={`animate-notice-in flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                  isCompleted
                    ? "border-emerald/35 bg-emerald/[0.04]"
                    : "border-border-subtle bg-surface hover:border-primary/40"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {tier ? (
                    <CrestBadge tier={tier} size="sm" />
                  ) : (
                    <div
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-muted font-mono text-[11px] font-bold text-foreground-muted"
                      aria-hidden="true"
                    >
                      #{edition}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-foreground">
                        {label}
                      </p>
                      <span className="font-mono text-[11px] text-foreground-muted">
                        #{edition}
                      </span>
                    </div>
                    <p className="truncate text-xs text-foreground-muted">
                      {bestRun
                        ? `${bestRun.score}/${bestRun.totalQuestions} • ${title}`
                        : isCompleted
                          ? "Completed"
                          : `${dateKey} • 20 questions`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playTapSound(muted);
                    onSelectDate(dateKey);
                  }}
                  className={`tactile-btn inline-flex min-h-[38px] shrink-0 items-center rounded-lg px-3.5 text-xs font-bold ${
                    isCompleted
                      ? "border border-border-subtle bg-surface text-foreground hover:border-primary/40"
                      : "bg-primary text-white hover:bg-primary-dark"
                  }`}
                >
                  {isCompleted ? "Replay" : "Play →"}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
