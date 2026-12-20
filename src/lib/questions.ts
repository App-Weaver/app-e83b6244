import {
  ANCIENT_AND_MEDIEVAL_QUESTIONS,
  ERA_BY_ID,
  ERA_LIST,
  type EraId,
  type EraMeta,
  type TriviaQuestion,
} from "./questions-ancient-medieval";
import { EXTRA_QUESTIONS } from "./questions-extra";
import { MODERN_AND_SPACE_QUESTIONS } from "./questions-modern-space";

export { ERA_BY_ID, ERA_LIST };
export type { EraId, EraMeta, TriviaQuestion };

export const ALL_QUESTIONS: TriviaQuestion[] = [
  ...ANCIENT_AND_MEDIEVAL_QUESTIONS,
  ...MODERN_AND_SPACE_QUESTIONS,
  ...EXTRA_QUESTIONS,
];

export const GAME_LENGTH = 20;
export const ARCHIVE_DAYS_COUNT = 30;

export interface PlayableQuestion extends TriviaQuestion {
  shuffledOptions: string[];
  shuffledCorrectIndex: number;
}

/** Mulberry32 deterministic PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function toPlayable(q: TriviaQuestion, rng: () => number): PlayableQuestion {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
  const shuffled = shuffleWithRng(indexed, rng);
  return {
    ...q,
    shuffledOptions: shuffled.map((o) => o.text),
    shuffledCorrectIndex: shuffled.findIndex((o) => o.isCorrect),
  };
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2025, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export function getRecentArchiveDates(todayKey: string, count = ARCHIVE_DAYS_COUNT): string[] {
  const dates: string[] = [];
  for (let i = 1; i <= count; i++) {
    dates.push(shiftDateKey(todayKey, -i));
  }
  return dates;
}

export function formatArchiveDateLabel(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return "Today";
  if (dateKey === shiftDateKey(todayKey, -1)) return "Yesterday";
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2025, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function getDailyEditionNumber(dateKey: string): number {
  const epochMs = Date.UTC(2025, 0, 1);
  const [y, m, d] = dateKey.split("-").map(Number);
  const targetMs = Date.UTC(y || 2025, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((targetMs - epochMs) / 86_400_000) + 1);
}

/**
 * Deterministic 20-question Daily Chronicle:
 * Uses a cycle-partitioned deck per era (28 questions / 4 per day = 7 disjoint days per cycle)
 * so every day of a 7-day cycle has 100% unique, non-repeating questions, and cycle boundaries
 * also avoid repeating the immediately preceding day's questions.
 */
export function getDailyQuestions(dateKey: string): PlayableQuestion[] {
  const dayIndex = getDailyEditionNumber(dateKey) - 1;
  const perEra = 4;
  const selected: TriviaQuestion[] = [];

  for (const era of ERA_LIST) {
    const pool = ALL_QUESTIONS.filter((q) => q.era === era.id);
    const daysPerCycle = Math.max(1, Math.floor(pool.length / perEra));
    const cycleNum = Math.floor(dayIndex / daysPerCycle);
    const slotInCycle = ((dayIndex % daysPerCycle) + daysPerCycle) % daysPerCycle;

    const cycleDeck = shuffleWithRng(
      pool,
      mulberry32(hashString(`crown-chronicle-cycle-v2:${era.id}:${cycleNum}`)),
    );

    // Ensure slot 0 of this cycle never repeats slot (daysPerCycle - 1) of the previous cycle,
    // by swapping any colliding items in slot 0 with safe items in middle slots (never touching the last slot).
    if (cycleNum > 0 && daysPerCycle >= 4) {
      const prevDeck = shuffleWithRng(
        pool,
        mulberry32(hashString(`crown-chronicle-cycle-v2:${era.id}:${cycleNum - 1}`)),
      );
      const prevLastIds = new Set(
        prevDeck.slice((daysPerCycle - 1) * perEra, daysPerCycle * perEra).map((q) => q.id),
      );
      let swapCursor = perEra * 2; // start in slot 2, well clear of slot 0 and last slot
      const swapLimit = (daysPerCycle - 1) * perEra;
      for (let i = 0; i < perEra; i++) {
        if (prevLastIds.has(cycleDeck[i].id)) {
          while (swapCursor < swapLimit && prevLastIds.has(cycleDeck[swapCursor].id)) {
            swapCursor += 1;
          }
          if (swapCursor < swapLimit) {
            const tmp = cycleDeck[i];
            cycleDeck[i] = cycleDeck[swapCursor];
            cycleDeck[swapCursor] = tmp;
            swapCursor += 1;
          }
        }
      }
    }

    selected.push(...cycleDeck.slice(slotInCycle * perEra, (slotInCycle + 1) * perEra));
  }

  const dayOrderRng = mulberry32(hashString(`crown-chronicle-order-v2:${dateKey}`));
  return shuffleWithRng(selected, dayOrderRng).map((q) => toPlayable(q, dayOrderRng));
}

/**
 * Randomized 20-question Practice Game, either balanced across all eras or focused on one era.
 */
export function getPracticeQuestions(eraFilter: EraId | "all" = "all"): PlayableQuestion[] {
  const seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff);
  const rng = mulberry32(seed);

  if (eraFilter !== "all") {
    const pool = ALL_QUESTIONS.filter((q) => q.era === eraFilter);
    return shuffleWithRng(pool, rng)
      .slice(0, GAME_LENGTH)
      .map((q) => toPlayable(q, rng));
  }

  const selected: TriviaQuestion[] = [];
  for (const era of ERA_LIST) {
    const pool = ALL_QUESTIONS.filter((q) => q.era === era.id);
    selected.push(...shuffleWithRng(pool, rng).slice(0, 4));
  }

  return shuffleWithRng(selected, rng).map((q) => toPlayable(q, rng));
}
