"use client";

import {
  PEERAGE_TIERS,
  getAddressForGender,
  getCareerTier,
  getTitleForGender,
  type GenderChoice,
} from "@/lib/peerage";
import { ERA_LIST } from "@/lib/questions";
import type { PlayerProgress } from "@/lib/storage";
import { CrestBadge } from "./crest-badge";

interface PeerageModalProps {
  open: boolean;
  onClose: () => void;
  progress: PlayerProgress;
  gender: GenderChoice;
  onChangeGender: (gender: GenderChoice) => void;
}

export function PeerageModal({
  open,
  onClose,
  progress,
  gender,
  onChangeGender,
}: PeerageModalProps) {
  if (!open) return null;

  const currentTier = getCareerTier(progress.careerPoints);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/45 p-3 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="English Peerage & Mastery"
      onClick={onClose}
    >
      <div
        className="animate-card-enter flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/70 px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">
              The English Peerage
            </p>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Roll of Achievement
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface text-foreground-muted hover:text-foreground"
            aria-label="Close peerage modal"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Gender Title Selector */}
          <div className="rounded-xl border border-border-subtle bg-background/70 p-3.5">
            <p className="mb-2 text-xs font-semibold text-foreground-muted">
              Select Title Style (Gender-Specific Peerage)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "male", label: "Lord / Sir", sub: "Masculine" },
                  { id: "female", label: "Lady / Dame", sub: "Feminine" },
                  { id: "neutral", label: "Sovereign", sub: "Neutral" },
                ] as const
              ).map((opt) => {
                const active = gender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeGender(opt.id)}
                    className={`tactile-btn flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center ${
                      active
                        ? "border-primary bg-primary text-white shadow-sm"
                        : "border-border-subtle bg-surface text-foreground hover:border-primary/40"
                    }`}
                  >
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span
                      className={`text-[10px] ${
                        active ? "text-white/80" : "text-foreground-muted"
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Era Mastery Crests */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold tracking-wider text-foreground-muted uppercase">
              Category &amp; Era Mastery
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ERA_LIST.map((era) => {
                const correct = progress.eraCorrect[era.id] ?? 0;
                const total = progress.eraTotal[era.id] ?? 0;
                const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
                return (
                  <div
                    key={era.id}
                    className="rounded-xl border border-border-subtle bg-background/50 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${era.badgeBg} ${era.badgeText}`}
                      >
                        {era.shortLabel}
                      </span>
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {total > 0 ? `${pct}% (${correct}/${total})` : "Uncharted"}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border-subtle/70">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: era.accentHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Full 12-tier Ladder */}
          <div>
            <div className="mb-2.5 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-foreground-muted uppercase">
                Career Peerage Ladder
              </h3>
              <span className="font-mono text-xs font-semibold text-primary">
                {progress.careerPoints} Crown Pts
              </span>
            </div>
            <div className="space-y-2">
              {PEERAGE_TIERS.map((tier) => {
                const unlocked = progress.careerPoints >= tier.careerPointsRequired;
                const isCurrent = tier.id === currentTier.id;
                const title = getTitleForGender(tier, gender);
                const address = getAddressForGender(tier, gender);
                return (
                  <div
                    key={tier.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                      isCurrent
                        ? "border-primary bg-primary/[0.06] shadow-xs"
                        : unlocked
                          ? "border-border-subtle bg-surface"
                          : "border-border-subtle/60 bg-background/50 opacity-70"
                    }`}
                  >
                    <CrestBadge tier={tier} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-display truncate text-base font-bold text-foreground">
                          {title}
                        </p>
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground-muted">
                          {address}
                        </span>
                        {isCurrent && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-foreground-muted">{tier.motto}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-xs font-semibold text-foreground">
                        {tier.careerPointsRequired} pts
                      </p>
                      <p className="text-[10px] text-foreground-muted">
                        Game: {tier.gameScoreRequired}/20
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
