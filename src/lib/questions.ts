import {
  ANCIENT_AND_MEDIEVAL_QUESTIONS,
  ERA_BY_ID,
  ERA_LIST,
  type EraId,
  type EraMeta,
  type TriviaQuestion,
} from "./questions-ancient-medieval";
import { MODERN_AND_SPACE_QUESTIONS } from "./questions-modern-space";

export { ERA_BY_ID, ERA_LIST };
export type { EraId, EraMeta, TriviaQuestion };

export const ALL_QUESTIONS: TriviaQuestion[] = [
  ...ANCIENT_AND_MEDIEVAL_QUESTIONS,
  ...MODERN_AND_SPACE_QUESTIONS,
];

export const GAME_LENGTH = 20;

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

export function getDailyEditionNumber(dateKey: string): number {
  const epochMs = Date.UTC(2025, 0, 1);
  const [y, m, d] = dateKey.split("-").map(Number);
  const targetMs = Date.UTC(y || 2025, (m || 1) - 1, d || 1);
  return Math.max(1, Math.floor((targetMs - epochMs) / 86_400_000) + 1);
}

/**
 * Deterministic 20-question Daily Chronicle: 4 questions from each of the 5 eras
 * (Ancient, Medieval, Early Modern, Modern, US Space Race), shuffled in a shared daily order.
 */
export function getDailyQuestions(dateKey: string): PlayableQuestion[] {
  const rng = mulberry32(hashString(`crown-chronicle-daily:${dateKey}`));
  const selected: TriviaQuestion[] = [];

  for (const era of ERA_LIST) {
    const pool = ALL_QUESTIONS.filter((q) => q.era === era.id);
    const picked = shuffleWithRng(pool, rng).slice(0, 4);
    selected.push(...picked);
  }

  return shuffleWithRng(selected, rng).map((q) => toPlayable(q, rng));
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
