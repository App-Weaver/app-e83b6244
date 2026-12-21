import type { EraId } from "./questions";
import type { GenderChoice } from "./peerage";

export type GameMode = "daily" | "practice";

export interface EraCountMap {
  ancient: number;
  medieval: number;
  "early-modern": number;
  modern: number;
  "space-race": number;
  literature: number;
  composers: number;
  renaissance: number;
  art: number;
}

export interface RunRecord {
  id: string;
  mode: GameMode;
  dailyDate: string | null;
  eraFilter: EraId | "all";
  score: number;
  totalQuestions: number;
  rankId: string;
  gender: GenderChoice;
  eraCorrect: Partial<EraCountMap>;
  eraTotal: Partial<EraCountMap>;
  answersGrid: string; // 20 chars of "1" (correct) or "0" (wrong)
  createdAt: string;
}

export interface PlayerProgress {
  gender: GenderChoice | null;
  displayName?: string;
  guestName?: string;
  careerPoints: number;
  gamesPlayed: number;
  dailyDaysCompleted: string[]; // unique YYYY-MM-DD dates completed
  bestScore: number;
  bestStreak: number;
  eraCorrect: EraCountMap;
  eraTotal: EraCountMap;
  recentRuns: RunRecord[];
  updatedAt: string;
}

const STORAGE_KEY = "crown_chronicle_progress_v1";
const GUEST_ID_KEY = "crown_chronicle_guest_id_v1";

export function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^guest:[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const raw =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `guest:${raw}`;
    window.localStorage.setItem(GUEST_ID_KEY, nextId);
    return nextId;
  } catch {
    return "";
  }
}

export function emptyEraCounts(): EraCountMap {
  return {
    ancient: 0,
    medieval: 0,
    "early-modern": 0,
    modern: 0,
    "space-race": 0,
    literature: 0,
    composers: 0,
    renaissance: 0,
    art: 0,
  };
}

export function createInitialProgress(): PlayerProgress {
  return {
    gender: null,
    careerPoints: 0,
    gamesPlayed: 0,
    dailyDaysCompleted: [],
    bestScore: 0,
    bestStreak: 0,
    eraCorrect: emptyEraCounts(),
    eraTotal: emptyEraCounts(),
    recentRuns: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalProgress(): PlayerProgress {
  if (typeof window === "undefined") return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      gender:
        parsed.gender === "male" || parsed.gender === "female" || parsed.gender === "neutral"
          ? parsed.gender
          : null,
      displayName:
        typeof parsed.displayName === "string" && parsed.displayName.trim()
          ? parsed.displayName.slice(0, 32)
          : typeof parsed.guestName === "string"
            ? parsed.guestName.slice(0, 32)
            : "",
      guestName: typeof parsed.guestName === "string" ? parsed.guestName.slice(0, 32) : "",
      careerPoints: typeof parsed.careerPoints === "number" ? parsed.careerPoints : 0,
      gamesPlayed: typeof parsed.gamesPlayed === "number" ? parsed.gamesPlayed : 0,
      dailyDaysCompleted: Array.isArray(parsed.dailyDaysCompleted)
        ? parsed.dailyDaysCompleted.filter((d): d is string => typeof d === "string")
        : [],
      bestScore: typeof parsed.bestScore === "number" ? parsed.bestScore : 0,
      bestStreak: typeof parsed.bestStreak === "number" ? parsed.bestStreak : 0,
      eraCorrect: { ...emptyEraCounts(), ...(parsed.eraCorrect ?? {}) },
      eraTotal: { ...emptyEraCounts(), ...(parsed.eraTotal ?? {}) },
      recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 30) : [],
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createInitialProgress();
  }
}

export function saveLocalProgress(progress: PlayerProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeProgress(local: PlayerProgress, remote: PlayerProgress): PlayerProgress {
  const dailySet = new Set([...local.dailyDaysCompleted, ...remote.dailyDaysCompleted]);
  const runMap = new Map<string, RunRecord>();
  for (const run of [...remote.recentRuns, ...local.recentRuns]) {
    runMap.set(run.id, run);
  }
  const mergedRuns = Array.from(runMap.values())
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
    .slice(0, 30);

  const eraCorrect = emptyEraCounts();
  const eraTotal = emptyEraCounts();
  for (const key of Object.keys(eraCorrect) as EraId[]) {
    eraCorrect[key] = Math.max(local.eraCorrect[key] ?? 0, remote.eraCorrect[key] ?? 0);
    eraTotal[key] = Math.max(local.eraTotal[key] ?? 0, remote.eraTotal[key] ?? 0);
  }

  const mergedName =
    local.displayName?.trim() ||
    remote.displayName?.trim() ||
    local.guestName?.trim() ||
    remote.guestName?.trim() ||
    "";

  return {
    gender: remote.gender ?? local.gender,
    displayName: mergedName,
    guestName: mergedName,
    careerPoints: Math.max(local.careerPoints, remote.careerPoints),
    gamesPlayed: Math.max(local.gamesPlayed, remote.gamesPlayed),
    dailyDaysCompleted: Array.from(dailySet).sort(),
    bestScore: Math.max(local.bestScore, remote.bestScore),
    bestStreak: Math.max(local.bestStreak, remote.bestStreak),
    eraCorrect,
    eraTotal,
    recentRuns: mergedRuns,
    updatedAt: new Date().toISOString(),
  };
}
