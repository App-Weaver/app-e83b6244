"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import {
  createHubBridge,
  hasHubApiBackend,
  setHubAuthToken,
  type HubAuthSession,
} from "@/lib/hub-bridge";
import {
  getAddressForGender,
  getCareerTier,
  getGameTier,
  getNextCareerTier,
  getTitleForGender,
  type GenderChoice,
  type PeerageTier,
} from "@/lib/peerage";
import {
  ERA_LIST,
  formatArchiveDateLabel,
  getDailyEditionNumber,
  getDailyQuestions,
  getPracticeQuestions,
  getTodayDateKey,
  type EraId,
  type PlayableQuestion,
} from "@/lib/questions";
import {
  getStoredMuted,
  playFanfareSound,
  playTapSound,
  setStoredMuted,
  triggerHaptic,
} from "@/lib/sound";
import {
  createInitialProgress,
  emptyEraCounts,
  getOrCreateGuestId,
  loadLocalProgress,
  mergeProgress,
  saveLocalProgress,
  type EraCountMap,
  type GameMode,
  type PlayerProgress,
  type RunRecord,
} from "@/lib/storage";
import { ArchiveModal } from "./archive-modal";
import { CrestBadge } from "./crest-badge";
import { LeaderboardModal, type LeaderboardTab } from "./leaderboard-modal";
import { PeerageModal } from "./peerage-modal";
import { PlayView, type AnsweredEntry } from "./play-view";
import { ResultsView } from "./results-view";

export interface SessionUserInfo {
  id: string;
  name: string;
  email: string;
}

interface TriviaGameClientProps {
  initialUser?: SessionUserInfo | null;
  authConfigured?: boolean;
  hubSession?: HubAuthSession | null;
}

type Screen = "home" | "playing" | "results";

export function TriviaGameClient({
  initialUser = null,
  authConfigured = true,
  hubSession = null,
}: TriviaGameClientProps) {
  const [screen, setScreen] = useState<Screen>("home");
  const [progress, setProgress] = useState<PlayerProgress>(() => createInitialProgress());
  const [hydrated, setHydrated] = useState(false);
  const [muted, setMuted] = useState(false);
  const [eraFilter, setEraFilter] = useState<EraId | "all">("all");
  const [peerageOpen, setPeerageOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardTab>("daily");
  const [leaderboardDate, setLeaderboardDate] = useState<string | undefined>(undefined);
  const [guestId, setGuestId] = useState("");

  // Active game state
  const [activeMode, setActiveMode] = useState<GameMode>("daily");
  const [activeDailyDate, setActiveDailyDate] = useState<string>(() => getTodayDateKey());
  const [activeQuestions, setActiveQuestions] = useState<PlayableQuestion[]>([]);
  const [runKey, setRunKey] = useState(0);
  const [lastEntries, setLastEntries] = useState<AnsweredEntry[]>([]);
  const [lastBestStreak, setLastBestStreak] = useState(0);
  const [promotedFrom, setPromotedFrom] = useState<PeerageTier | null>(null);

  const bridgeRef = useRef<ReturnType<typeof createHubBridge> | null>(null);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const dailyEdition = useMemo(() => getDailyEditionNumber(todayKey), [todayKey]);

  const effectiveUser = hubSession?.user ?? initialUser;
  const activeGender: GenderChoice = progress.gender ?? "neutral";
  const careerTier = getCareerTier(progress.careerPoints);
  const nextTier = getNextCareerTier(progress.careerPoints);
  const todayDailyDone = progress.dailyDaysCompleted.includes(todayKey);
  const todayDailyRun = progress.recentRuns.find(
    (r) => r.mode === "daily" && r.dailyDate === todayKey,
  );

  // Hydrate local progress, guest ID & audio preference after mount without sync setState in effect
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setProgress(loadLocalProgress());
      setGuestId(getOrCreateGuestId());
      setMuted(getStoredMuted());
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Hub bridge lifecycle
  useEffect(() => {
    const bridge = createHubBridge();
    bridgeRef.current = bridge;
    return () => {
      bridge.destroy();
      bridgeRef.current = null;
    };
  }, []);

  // Sync with cloud when signed in (either web Neon Auth or Hub Firebase token)
  useEffect(() => {
    if (!hydrated) return;
    if (hubSession?.accessToken) {
      setHubAuthToken(hubSession.accessToken);
    }
    if (!effectiveUser || !hasHubApiBackend()) return;

    let cancelled = false;
    void fetch("/api/progress", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { progress?: PlayerProgress | null } | null) => {
        if (cancelled || !data?.progress) return;
        setProgress((local) => {
          const merged = mergeProgress(local, data.progress!);
          saveLocalProgress(merged);
          return merged;
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [effectiveUser, hubSession?.accessToken, hydrated]);

  const persistProgress = useCallback(
    (next: PlayerProgress, run?: RunRecord) => {
      saveLocalProgress(next);
      if (!hasHubApiBackend()) return;

      if (effectiveUser) {
        void fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: next.displayName?.trim() || undefined,
            gender: next.gender,
            careerPoints: next.careerPoints,
            gamesPlayed: next.gamesPlayed,
            bestScore: next.bestScore,
            bestStreak: next.bestStreak,
            eraCorrect: next.eraCorrect,
            eraTotal: next.eraTotal,
            run,
          }),
        }).catch(() => {});
        return;
      }

      // Guest leaderboard submission (sign-in optional)
      const activeGuestId = guestId || getOrCreateGuestId();
      if (activeGuestId && (run || next.careerPoints > 0 || next.gamesPlayed > 0)) {
        void fetch("/api/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guestId: activeGuestId,
            displayName: next.displayName?.trim() || next.guestName?.trim() || "Guest Scholar",
            gender: next.gender ?? "neutral",
            careerPoints: next.careerPoints,
            gamesPlayed: next.gamesPlayed,
            bestScore: next.bestScore,
            bestStreak: next.bestStreak,
            run,
          }),
        }).catch(() => {});
      }
    },
    [effectiveUser, guestId],
  );

  const handleSaveDisplayName = useCallback(
    async (name: string) => {
      const cleaned = name.trim().slice(0, 32);
      if (!cleaned || cleaned.includes("@")) return;
      const activeGuestId = guestId || getOrCreateGuestId();
      if (activeGuestId && !guestId) setGuestId(activeGuestId);

      let updated: PlayerProgress = progress;
      setProgress((prev) => {
        updated = {
          ...prev,
          displayName: cleaned,
          guestName: cleaned,
          updatedAt: new Date().toISOString(),
        };
        saveLocalProgress(updated);
        return updated;
      });

      if (hasHubApiBackend() && (effectiveUser || activeGuestId)) {
        const latestDaily = updated.recentRuns.find(
          (r) => r.mode === "daily" && r.dailyDate === todayKey,
        );
        await fetch("/api/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            guestId: effectiveUser ? undefined : activeGuestId,
            displayName: cleaned,
            gender: updated.gender ?? "neutral",
            careerPoints: updated.careerPoints,
            gamesPlayed: updated.gamesPlayed,
            bestScore: updated.bestScore,
            bestStreak: updated.bestStreak,
            run: latestDaily,
          }),
        }).catch(() => {});
      }
    },
    [effectiveUser, guestId, progress, todayKey],
  );

  const handleSelectGender = useCallback(
    (gender: GenderChoice) => {
      playTapSound(muted);
      triggerHaptic("tap");
      setProgress((prev) => {
        const next: PlayerProgress = {
          ...prev,
          gender,
          updatedAt: new Date().toISOString(),
        };
        persistProgress(next);
        return next;
      });
    },
    [muted, persistProgress],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setStoredMuted(next);
      if (!next) playTapSound(false);
      return next;
    });
  }, []);

  const startDailyGame = useCallback(
    (dateKey?: string) => {
      const targetDate = dateKey ?? todayKey;
      playTapSound(muted);
      triggerHaptic("tap");
      const questions = getDailyQuestions(targetDate);
      setArchiveOpen(false);
      setActiveMode("daily");
      setActiveDailyDate(targetDate);
      setActiveQuestions(questions);
      setRunKey((k) => k + 1);
      setPromotedFrom(null);
      setScreen("playing");

      void bridgeRef.current?.reportProgress({
        date: targetDate,
        status: "in-progress",
        updatedAt: new Date().toISOString(),
      });
    },
    [muted, todayKey],
  );

  const startPracticeGame = useCallback(
    (overrideEra?: EraId | "all") => {
      playTapSound(muted);
      triggerHaptic("tap");
      const chosenEra = overrideEra ?? eraFilter;
      const questions = getPracticeQuestions(chosenEra);
      setActiveMode("practice");
      setActiveQuestions(questions);
      setRunKey((k) => k + 1);
      setPromotedFrom(null);
      setScreen("playing");
    },
    [eraFilter, muted],
  );

  const handleCompleteRun = useCallback(
    (entries: AnsweredEntry[], bestStreak: number) => {
      const score = entries.filter((e) => e.correct).length;
      const gameTier = getGameTier(score);
      const genderUsed: GenderChoice = progress.gender ?? "neutral";
      const prevCareerTier = getCareerTier(progress.careerPoints);

      const runEraCorrect: EraCountMap = emptyEraCounts();
      const runEraTotal: EraCountMap = emptyEraCounts();
      for (const entry of entries) {
        runEraTotal[entry.question.era] += 1;
        if (entry.correct) {
          runEraCorrect[entry.question.era] += 1;
        }
      }

      const nextEraCorrect: EraCountMap = { ...progress.eraCorrect };
      const nextEraTotal: EraCountMap = { ...progress.eraTotal };
      for (const era of ERA_LIST) {
        nextEraCorrect[era.id] = (nextEraCorrect[era.id] ?? 0) + runEraCorrect[era.id];
        nextEraTotal[era.id] = (nextEraTotal[era.id] ?? 0) + runEraTotal[era.id];
      }

      const answersGrid = entries.map((e) => (e.correct ? "1" : "0")).join("");
      const runId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const newRun: RunRecord = {
        id: runId,
        mode: activeMode,
        dailyDate: activeMode === "daily" ? activeDailyDate : null,
        eraFilter: activeMode === "daily" ? "all" : eraFilter,
        score,
        totalQuestions: entries.length,
        rankId: gameTier.id,
        gender: genderUsed,
        eraCorrect: runEraCorrect,
        eraTotal: runEraTotal,
        answersGrid,
        createdAt: new Date().toISOString(),
      };

      const dailyDays = new Set(progress.dailyDaysCompleted);
      if (activeMode === "daily") {
        dailyDays.add(activeDailyDate);
      }

      const nextCareerPoints = progress.careerPoints + score;
      const nextCareerTier = getCareerTier(nextCareerPoints);

      const nextProgress: PlayerProgress = {
        ...progress,
        careerPoints: nextCareerPoints,
        gamesPlayed: progress.gamesPlayed + 1,
        dailyDaysCompleted: Array.from(dailyDays).sort(),
        bestScore: Math.max(progress.bestScore, score),
        bestStreak: Math.max(progress.bestStreak, bestStreak),
        eraCorrect: nextEraCorrect,
        eraTotal: nextEraTotal,
        recentRuns: [newRun, ...progress.recentRuns].slice(0, 30),
        updatedAt: new Date().toISOString(),
      };

      setProgress(nextProgress);
      persistProgress(nextProgress, newRun);
      setLastEntries(entries);
      setLastBestStreak(bestStreak);
      setPromotedFrom(nextCareerTier.level > prevCareerTier.level ? prevCareerTier : null);
      setScreen("results");

      playFanfareSound(muted);
      triggerHaptic("milestone");

      if (activeMode === "daily") {
        const title = getTitleForGender(gameTier, genderUsed);
        void bridgeRef.current?.reportProgress({
          date: activeDailyDate,
          status: "solved",
          summaryNote: `${score}/${entries.length} — ${title}`,
          metrics: { score, medal: title },
          updatedAt: new Date().toISOString(),
        });
      }
      void bridgeRef.current?.notifyBreakPoint("round_complete");
    },
    [activeDailyDate, activeMode, eraFilter, muted, persistProgress, progress],
  );

  const activeDailyEdition = useMemo(
    () => getDailyEditionNumber(activeDailyDate),
    [activeDailyDate],
  );
  const isArchiveDaily = activeMode === "daily" && activeDailyDate !== todayKey;

  if (screen === "playing" && activeQuestions.length > 0) {
    return (
      <PlayView
        key={runKey}
        mode={activeMode}
        dailyEdition={activeDailyEdition}
        dailyLabel={isArchiveDaily ? formatArchiveDateLabel(activeDailyDate, todayKey) : undefined}
        questions={activeQuestions}
        muted={muted}
        onExit={() => {
          playTapSound(muted);
          setScreen("home");
          void bridgeRef.current?.notifyBreakPoint("return_to_menu");
        }}
        onComplete={handleCompleteRun}
      />
    );
  }

  if (screen === "results") {
    return (
      <>
        <ResultsView
          mode={activeMode}
          dailyEdition={activeDailyEdition}
          dailyDate={activeDailyDate}
          isArchiveDaily={isArchiveDaily}
          entries={lastEntries}
          bestStreak={lastBestStreak}
          gender={activeGender}
          progress={progress}
          promotedFrom={promotedFrom}
          onPlayAgain={() => startPracticeGame()}
          onPlayOtherMode={() => startDailyGame(todayKey)}
          onHome={() => {
            playTapSound(muted);
            setScreen("home");
          }}
          onOpenPeerage={() => {
            playTapSound(muted);
            setPeerageOpen(true);
          }}
          onOpenLeaderboard={(tab, dateKey) => {
            playTapSound(muted);
            setLeaderboardTab(tab);
            setLeaderboardDate(dateKey);
            setLeaderboardOpen(true);
          }}
          onOpenArchive={() => {
            playTapSound(muted);
            setArchiveOpen(true);
          }}
        />
        <PeerageModal
          open={peerageOpen}
          onClose={() => setPeerageOpen(false)}
          progress={progress}
          gender={activeGender}
          onChangeGender={handleSelectGender}
        />
        <ArchiveModal
          open={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          todayKey={todayKey}
          progress={progress}
          gender={activeGender}
          muted={muted}
          onSelectDate={(dateKey) => startDailyGame(dateKey)}
        />
        <LeaderboardModal
          open={leaderboardOpen}
          initialTab={leaderboardTab}
          initialDate={leaderboardDate}
          onClose={() => setLeaderboardOpen(false)}
          isSignedIn={Boolean(effectiveUser)}
          authConfigured={authConfigured}
          guestId={guestId}
          displayName={
            progress.displayName?.trim() ||
            progress.guestName?.trim() ||
            (effectiveUser?.name && !effectiveUser.name.includes("@") ? effectiveUser.name : "")
          }
          onSaveDisplayName={handleSaveDisplayName}
          progress={progress}
          gender={activeGender}
          muted={muted}
        />
      </>
    );
  }

  // HOME SCREEN — Boot-to-play in 1 tap, thumb-zone primary controls
  const careerTitle = getTitleForGender(careerTier, activeGender);
  const careerAddress = getAddressForGender(careerTier, activeGender);
  const nextTitle = nextTier ? getTitleForGender(nextTier, activeGender) : null;
  const careerPct = nextTier
    ? Math.min(
        100,
        Math.round(
          ((progress.careerPoints - careerTier.careerPointsRequired) /
            Math.max(1, nextTier.careerPointsRequired - careerTier.careerPointsRequired)) *
            100,
        ),
      )
    : 100;

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col px-4 pt-3 pb-6">
      {/* Compact Header */}
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-gold shadow-xs">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <path d="M3 17L5.5 7.5L10 12L12 5L14 12L18.5 7.5L21 17H3ZM4 19H20V21H4V19Z" />
            </svg>
          </div>
          <div>
            <p className="font-display text-lg leading-none font-bold text-foreground">
              Crown &amp; Chronicle
            </p>
            <p className="text-[11px] font-medium text-foreground-muted">
              Western History Trivia
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface text-sm text-foreground-muted hover:text-foreground"
          >
            {muted ? "🔇" : "🔊"}
          </button>

          {effectiveUser ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden max-w-[110px] truncate text-xs font-medium text-foreground-muted sm:inline">
                {effectiveUser.name || effectiveUser.email}
              </span>
              {!hubSession && (
                <SignOutButton className="tactile-btn inline-flex min-h-[40px] items-center rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground-muted hover:text-foreground" />
              )}
            </div>
          ) : authConfigured ? (
            <Link
              href="/auth"
              className="tactile-btn inline-flex min-h-[40px] items-center rounded-full border border-border-subtle bg-surface px-3.5 text-xs font-semibold text-primary hover:border-primary/40"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      </header>

      {/* Hero Peerage Card */}
      <section className="animate-card-enter mb-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <CrestBadge tier={careerTier} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.12em] text-primary uppercase">
              English Peerage • Level {careerTier.level}/12
            </p>
            <h1 className="font-display truncate text-2xl leading-tight font-bold text-foreground">
              {careerTitle}
            </h1>
            <p className="text-xs text-foreground-muted">
              {careerAddress} • {progress.careerPoints} Crown pts • {progress.dailyDaysCompleted.length}{" "}
              {progress.dailyDaysCompleted.length === 1 ? "daily" : "dailies"}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                playTapSound(muted);
                setLeaderboardTab("daily");
                setLeaderboardDate(undefined);
                setLeaderboardOpen(true);
              }}
              className="tactile-btn inline-flex min-h-[38px] items-center justify-center rounded-xl border border-gold/60 bg-gold-soft/60 px-3 text-xs font-bold text-amber-950 hover:border-gold"
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound(muted);
                setPeerageOpen(true);
              }}
              className="tactile-btn inline-flex min-h-[38px] items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/70 px-3 text-xs font-semibold text-foreground hover:border-primary/40"
            >
              Ranks
            </button>
          </div>
        </div>

        {/* Career progress bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium text-foreground-muted">
              {nextTitle
                ? `Next title: ${nextTitle}`
                : "Sovereign of the Western Canon"}
            </span>
            <span className="font-mono font-semibold text-primary">
              {nextTier
                ? `${nextTier.careerPointsRequired - progress.careerPoints} pts to go`
                : "Max Rank"}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${careerPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Gender-Specific Peerage Selector */}
      <section
        className={`animate-card-enter mb-3 rounded-2xl border p-3.5 ${
          hydrated && progress.gender === null
            ? "border-gold/70 bg-gold-soft/45"
            : "border-border-subtle bg-surface"
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-foreground">
            Choose Your Title Form
          </p>
          <span className="text-[11px] text-foreground-muted">
            Gender-specific English ranks
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "male", label: "Gentleman", example: "Knight → King" },
              { id: "female", label: "Lady", example: "Dame → Queen" },
              { id: "neutral", label: "Scholar", example: "Peer → Sovereign" },
            ] as const
          ).map((opt) => {
            const selected = progress.gender === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectGender(opt.id)}
                className={`tactile-btn flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center ${
                  selected
                    ? "border-primary bg-primary text-white shadow-xs"
                    : "border-border-subtle bg-background/70 text-foreground hover:border-primary/40"
                }`}
              >
                <span className="text-xs font-bold">{opt.label}</span>
                <span
                  className={`text-[10px] ${
                    selected ? "text-white/85" : "text-foreground-muted"
                  }`}
                >
                  {opt.example}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Rules Strip */}
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-border-subtle/80 bg-surface/80 px-2 py-2">
          <p className="font-mono text-sm font-bold text-foreground">20 Qs</p>
          <p className="text-[10px] font-medium text-foreground-muted">1 pt each</p>
        </div>
        <div className="rounded-xl border border-border-subtle/80 bg-surface/80 px-2 py-2">
          <p className="font-mono text-sm font-bold text-foreground">No Timer</p>
          <p className="text-[10px] font-medium text-foreground-muted">Think deeply</p>
        </div>
        <div className="rounded-xl border border-border-subtle/80 bg-surface/80 px-2 py-2">
          <p className="font-mono text-sm font-bold text-foreground">2 Seals</p>
          <p className="text-[10px] font-medium text-foreground-muted">50/50 &amp; Clue</p>
        </div>
      </div>

      {/* Spacer pushes primary Play triggers into lower 40% thumb zone */}
      <div className="flex-1" />

      {/* Lower Thumb Zone: Daily Chronicle + Archive + Practice Game + Era Pills */}
      <section className="space-y-2.5 pt-1">
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={() => startDailyGame(todayKey)}
            className="tactile-btn flex min-h-[58px] flex-1 items-center justify-between rounded-2xl bg-primary px-4 py-3 text-left text-white shadow-md hover:bg-primary-dark sm:px-5"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-gold-soft uppercase">
                Daily Chronicle #{dailyEdition} • {todayKey}
              </p>
              <p className="font-display truncate text-xl leading-tight font-bold">
                {todayDailyDone
                  ? `Replay Today (${todayDailyRun?.score ?? 0}/20)`
                  : "Play Today's Daily"}
              </p>
            </div>
            <span className="ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg font-bold">
              →
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound(muted);
              setArchiveOpen(true);
            }}
            className="tactile-btn flex min-h-[58px] shrink-0 flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface px-3.5 text-center shadow-xs hover:border-primary/40"
          >
            <span className="text-xs font-bold text-primary">Archive</span>
            <span className="text-[10px] font-medium text-foreground-muted">Past days</span>
          </button>
        </div>

        {/* Practice Era Focus Pills */}
        <div className="rounded-2xl border border-border-subtle bg-surface p-3 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">Practice Focus</span>
            <span className="text-[11px] text-foreground-muted">
              9 History &amp; Culture Categories
            </span>
          </div>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                playTapSound(muted);
                setEraFilter("all");
              }}
              className={`tactile-btn min-h-[34px] rounded-full px-3 text-xs font-semibold ${
                eraFilter === "all"
                  ? "bg-foreground text-white"
                  : "bg-surface-muted text-foreground-muted hover:text-foreground"
              }`}
            >
              All Categories
            </button>
            {ERA_LIST.map((era) => {
              const active = eraFilter === era.id;
              return (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => {
                    playTapSound(muted);
                    setEraFilter(era.id);
                  }}
                  className={`tactile-btn min-h-[34px] rounded-full px-3 text-xs font-semibold ${
                    active
                      ? "bg-primary text-white"
                      : "bg-surface-muted text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {era.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => startPracticeGame()}
            className="tactile-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-primary/25 bg-background px-4 py-2.5 text-sm font-bold text-primary hover:border-primary/50 hover:bg-primary/[0.04]"
          >
            <span>
              Start Practice Game (
              {eraFilter === "all"
                ? "All 9 Categories"
                : ERA_LIST.find((e) => e.id === eraFilter)?.label}
              )
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <PeerageModal
        open={peerageOpen}
        onClose={() => setPeerageOpen(false)}
        progress={progress}
        gender={activeGender}
        onChangeGender={handleSelectGender}
      />
      <ArchiveModal
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        todayKey={todayKey}
        progress={progress}
        gender={activeGender}
        muted={muted}
        onSelectDate={(dateKey) => startDailyGame(dateKey)}
      />
      <LeaderboardModal
        open={leaderboardOpen}
        initialTab={leaderboardTab}
        initialDate={leaderboardDate}
        onClose={() => setLeaderboardOpen(false)}
        isSignedIn={Boolean(effectiveUser)}
        authConfigured={authConfigured}
        guestId={guestId}
        displayName={
          progress.displayName?.trim() ||
          progress.guestName?.trim() ||
          (effectiveUser?.name && !effectiveUser.name.includes("@") ? effectiveUser.name : "")
        }
        onSaveDisplayName={handleSaveDisplayName}
        progress={progress}
        gender={activeGender}
        muted={muted}
      />
    </main>
  );
}
