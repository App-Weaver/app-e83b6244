"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ERA_BY_ID, type PlayableQuestion } from "@/lib/questions";
import {
  playCorrectSound,
  playSealSound,
  playTapSound,
  playWrongSound,
  triggerHaptic,
} from "@/lib/sound";
import type { GameMode } from "@/lib/storage";

export interface AnsweredEntry {
  question: PlayableQuestion;
  selectedIndex: number;
  correct: boolean;
}

interface Particle {
  id: number;
  dx: string;
  dy: string;
  rot: string;
  color: string;
}

interface PlayViewProps {
  mode: GameMode;
  dailyEdition?: number;
  dailyLabel?: string;
  questions: PlayableQuestion[];
  muted: boolean;
  onExit: () => void;
  onComplete: (entries: AnsweredEntry[], bestStreak: number) => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];
const PARTICLE_COLORS = ["#D4AF37", "#1D6B48", "#7C1D2E", "#F59E0B", "#10B981"];

export function PlayView({
  mode,
  dailyEdition,
  dailyLabel,
  questions,
  muted,
  onExit,
  onComplete,
}: PlayViewProps) {
  const [index, setIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [entries, setEntries] = useState<AnsweredEntry[]>([]);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [sealsLeft, setSealsLeft] = useState(2);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [hintRevealed, setHintRevealed] = useState(false);
  const [screenJolt, setScreenJolt] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [archivistNote, setArchivistNote] = useState<string | null>(null);
  const [archivistError, setArchivistError] = useState<string | null>(null);
  const [archivistLoading, setArchivistLoading] = useState(false);
  const particleIdRef = useRef(0);

  const currentQuestion = questions[index];
  const isAnswered = selectedIndex !== null;
  const isLast = index === questions.length - 1;
  const score = useMemo(() => entries.filter((e) => e.correct).length, [entries]);
  const eraMeta = ERA_BY_ID[currentQuestion.era];

  const spawnParticles = useCallback(() => {
    const burst: Particle[] = Array.from({ length: 12 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
      const dist = 36 + Math.random() * 52;
      particleIdRef.current += 1;
      return {
        id: particleIdRef.current,
        dx: `${Math.round(Math.cos(angle) * dist)}px`,
        dy: `${Math.round(Math.sin(angle) * dist - 14)}px`,
        rot: `${Math.round((Math.random() - 0.5) * 260)}deg`,
        color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
      };
    });
    setParticles(burst);
    setTimeout(() => setParticles([]), 620);
  }, []);

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (isAnswered || eliminatedIndices.includes(optIdx)) return;

      const isCorrect = optIdx === currentQuestion.shuffledCorrectIndex;
      setSelectedIndex(optIdx);

      const newEntry: AnsweredEntry = {
        question: currentQuestion,
        selectedIndex: optIdx,
        correct: isCorrect,
      };
      setEntries((prev) => [...prev, newEntry]);

      if (isCorrect) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));
        playCorrectSound(nextStreak, muted);
        triggerHaptic(nextStreak > 0 && nextStreak % 5 === 0 ? "milestone" : "correct");
        spawnParticles();
      } else {
        setStreak(0);
        playWrongSound(muted);
        triggerHaptic("wrong");
        setScreenJolt(true);
        setTimeout(() => setScreenJolt(false), 260);
      }
    },
    [currentQuestion, eliminatedIndices, isAnswered, muted, spawnParticles, streak],
  );

  const handleNext = useCallback(() => {
    if (!isAnswered) return;
    playTapSound(muted);
    triggerHaptic("tap");

    if (isLast) {
      onComplete(entries, bestStreak);
      return;
    }

    setIndex((i) => i + 1);
    setSelectedIndex(null);
    setEliminatedIndices([]);
    setHintRevealed(false);
    setArchivistNote(null);
    setArchivistError(null);
    setArchivistLoading(false);
  }, [bestStreak, entries, isAnswered, isLast, muted, onComplete]);

  const handleUse5050 = useCallback(() => {
    if (isAnswered || sealsLeft <= 0 || eliminatedIndices.length > 0) return;
    const wrongIndices = currentQuestion.shuffledOptions
      .map((_, i) => i)
      .filter((i) => i !== currentQuestion.shuffledCorrectIndex);
    // Deterministically or randomly remove 2 wrong options
    const toRemove = wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2);
    setEliminatedIndices(toRemove);
    setSealsLeft((s) => s - 1);
    playSealSound(muted);
    triggerHaptic("tap");
  }, [currentQuestion, eliminatedIndices.length, isAnswered, muted, sealsLeft]);

  const handleUseHint = useCallback(() => {
    if (isAnswered || sealsLeft <= 0 || hintRevealed) return;
    setHintRevealed(true);
    setSealsLeft((s) => s - 1);
    playSealSound(muted);
    triggerHaptic("tap");
  }, [hintRevealed, isAnswered, muted, sealsLeft]);

  const handleAskArchivist = useCallback(async () => {
    if (archivistLoading || archivistNote) return;
    setArchivistLoading(true);
    setArchivistError(null);
    try {
      const res = await fetch("/api/archivist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: currentQuestion.id }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; note?: string; message?: string }
        | null;
      if (res.ok && data?.ok && data.note) {
        setArchivistNote(data.note);
      } else {
        setArchivistError(data?.message || "The Royal Archivist is unavailable right now.");
      }
    } catch {
      setArchivistError("Could not reach the Royal Archivist.");
    } finally {
      setArchivistLoading(false);
    }
  }, [archivistLoading, archivistNote, currentQuestion.id]);

  // Desktop keyboard shortcuts (1-5 to pick, Enter/Space to advance)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!isAnswered) {
        const num = Number(e.key);
        if (num >= 1 && num <= currentQuestion.shuffledOptions.length) {
          e.preventDefault();
          handleSelectOption(num - 1);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentQuestion.shuffledOptions.length, handleNext, handleSelectOption, isAnswered]);

  return (
    <div
      className={`mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col px-4 pt-3 pb-5 ${
        screenJolt ? "animate-screen-jolt" : ""
      }`}
    >
      {/* Top HUD */}
      <header className="flex items-center justify-between gap-2 pb-2.5">
        <button
          type="button"
          onClick={onExit}
          className="tactile-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground-muted hover:text-foreground"
        >
          <span aria-hidden="true">←</span>
          <span>
            {mode === "daily"
              ? `Daily #${dailyEdition ?? ""}${dailyLabel ? ` • ${dailyLabel}` : ""}`
              : "Practice"}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {streak >= 2 && (
            <span
              key={streak}
              className="animate-pop-in inline-flex items-center gap-1 rounded-full bg-gold-soft px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-gold/50"
            >
              <span aria-hidden="true">✦</span>
              <span>{streak} streak</span>
            </span>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 font-mono text-xs font-bold text-foreground">
            <span className="text-primary">{score}</span>
            <span className="text-foreground-muted">pts</span>
            <span className="text-border-subtle">|</span>
            <span>
              {index + 1}/{questions.length}
            </span>
          </div>
        </div>
      </header>

      {/* 20-step Chronicle Ribbon */}
      <div className="mb-3 flex gap-1" aria-label={`Question ${index + 1} of ${questions.length}`}>
        {questions.map((q, i) => {
          const entry = entries[i];
          let barClass = "bg-border-subtle/70";
          if (entry) {
            barClass = entry.correct ? "bg-emerald" : "bg-crimson";
          } else if (i === index) {
            barClass = "bg-primary";
          }
          return (
            <div
              key={q.id}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${barClass}`}
            />
          );
        })}
      </div>

      {/* Upper Half: Question Card */}
      <section
        key={currentQuestion.id}
        className="animate-card-enter relative mb-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs sm:p-5"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${eraMeta.badgeBg} ${eraMeta.badgeText}`}
            >
              {eraMeta.label}
            </span>
            <span className="text-[11px] font-medium text-foreground-muted">
              {currentQuestion.focus}
            </span>
          </div>
          <span className="font-mono text-[11px] text-foreground-muted">No timer</span>
        </div>

        <h1 className="font-display text-[1.28rem] leading-snug font-semibold text-foreground sm:text-2xl">
          {currentQuestion.prompt}
        </h1>

        {hintRevealed && (
          <div className="animate-pop-in mt-3 rounded-xl border border-gold/40 bg-gold-soft/65 px-3 py-2 text-xs text-amber-950">
            <span className="font-bold">Archivist&apos;s Clue: </span>
            {currentQuestion.hint}
          </div>
        )}

        {/* Particle burst anchor */}
        {particles.length > 0 && (
          <div
            className="pointer-events-none absolute top-1/2 left-1/2 z-20"
            aria-hidden="true"
          >
            {particles.map((p) => (
              <span
                key={p.id}
                className="animate-particle absolute h-2 w-2 rounded-xs"
                style={
                  {
                    backgroundColor: p.color,
                    "--dx": p.dx,
                    "--dy": p.dy,
                    "--rot": p.rot,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Post-Answer Educational Note (between question & bottom thumb zone) */}
      {isAnswered && (
        <section
          className={`animate-card-enter mb-3 rounded-2xl border p-4 ${
            selectedIndex === currentQuestion.shuffledCorrectIndex
              ? "border-emerald/35 bg-emerald/[0.06]"
              : "border-crimson/30 bg-crimson/[0.05]"
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <p
              className={`text-xs font-bold tracking-wide uppercase ${
                selectedIndex === currentQuestion.shuffledCorrectIndex
                  ? "text-emerald"
                  : "text-crimson"
              }`}
            >
              {selectedIndex === currentQuestion.shuffledCorrectIndex
                ? "+1 Crown Point — Correct!"
                : "Missed — Historical Note"}
            </p>
            <button
              type="button"
              onClick={() => void handleAskArchivist()}
              disabled={archivistLoading || Boolean(archivistNote)}
              className="tactile-btn inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-primary/40 disabled:opacity-60"
            >
              <span aria-hidden="true">✦</span>
              <span>
                {archivistLoading
                  ? "Consulting…"
                  : archivistNote
                    ? "Archivist Note"
                    : "Ask Archivist"}
              </span>
            </button>
          </div>
          <p className="text-sm leading-relaxed text-foreground">
            {currentQuestion.explanation}
          </p>
          {archivistNote && (
            <p className="animate-notice-in mt-2.5 border-t border-border-subtle/80 pt-2.5 text-xs leading-relaxed text-foreground-muted">
              <span className="font-semibold text-primary">Royal Archivist: </span>
              {archivistNote}
            </p>
          )}
          {archivistError && (
            <p className="animate-notice-in mt-2 text-xs text-foreground-muted">
              {archivistError}
            </p>
          )}
        </section>
      )}

      {/* Spacer pushes primary interactive controls into the lower thumb zone */}
      <div className="flex-1" />

      {/* Lower Thumb Zone: Royal Seals + Answer Options + Next CTA */}
      <div className="space-y-2.5 pt-1">
        {!isAnswered && (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-[11px] font-semibold text-foreground-muted">
              Royal Seals: <span className="font-mono text-primary">{sealsLeft}</span> left
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUse5050}
                disabled={sealsLeft <= 0 || eliminatedIndices.length > 0}
                className="tactile-btn inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground hover:border-gold disabled:opacity-40"
              >
                <span>50/50</span>
              </button>
              <button
                type="button"
                onClick={handleUseHint}
                disabled={sealsLeft <= 0 || hintRevealed}
                className="tactile-btn inline-flex min-h-[36px] items-center gap-1 rounded-full border border-border-subtle bg-surface px-3 text-xs font-semibold text-foreground hover:border-gold disabled:opacity-40"
              >
                <span>Clue</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {currentQuestion.shuffledOptions.map((option, optIdx) => {
            const isEliminated = eliminatedIndices.includes(optIdx);
            const isCorrectOpt = optIdx === currentQuestion.shuffledCorrectIndex;
            const isSelected = selectedIndex === optIdx;

            let styleClass =
              "border-border-subtle bg-surface text-foreground hover:border-primary/50 hover:bg-surface-muted/40";
            let animClass = "";

            if (isEliminated && !isAnswered) {
              styleClass =
                "border-border-subtle/40 bg-background/40 text-foreground-muted/40 line-through";
            } else if (isAnswered) {
              if (isCorrectOpt) {
                styleClass =
                  "border-emerald bg-emerald/12 text-emerald-950 font-semibold shadow-xs";
                animClass = isSelected ? "animate-correct-pulse" : "";
              } else if (isSelected) {
                styleClass = "border-crimson bg-crimson/10 text-red-950";
                animClass = "animate-shake-impact";
              } else {
                styleClass =
                  "border-border-subtle/50 bg-surface/60 text-foreground-muted/65";
              }
            }

            return (
              <button
                key={`${currentQuestion.id}-${optIdx}`}
                type="button"
                disabled={isAnswered || isEliminated}
                onClick={() => handleSelectOption(optIdx)}
                className={`tactile-btn ${styleClass} ${animClass} flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[15px] leading-snug`}
              >
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                    isAnswered && isCorrectOpt
                      ? "bg-emerald text-white"
                      : isAnswered && isSelected
                        ? "bg-crimson text-white"
                        : "bg-surface-muted text-foreground-muted"
                  }`}
                >
                  {isAnswered && isCorrectOpt
                    ? "✓"
                    : isAnswered && isSelected
                      ? "✕"
                      : OPTION_LETTERS[optIdx]}
                </span>
                <span className="flex-1">{option}</span>
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <button
            type="button"
            onClick={handleNext}
            className="tactile-btn animate-pop-in mt-1 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-bold text-white shadow-md hover:bg-primary-dark"
          >
            <span>{isLast ? "Claim Your Peerage Rank" : "Next Question"}</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </div>
  );
}
