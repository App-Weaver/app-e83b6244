import type { GenderChoice } from "./peerage";

export interface DailyLeaderboardEntry {
  rank: number;
  displayName: string;
  score: number;
  totalQuestions: number;
  rankId: string;
  gender: GenderChoice;
  isCurrentUser: boolean;
  completedAt: string;
}

export interface OverallLeaderboardEntry {
  rank: number;
  displayName: string;
  careerPoints: number;
  gamesPlayed: number;
  bestScore: number;
  gender: GenderChoice;
  tierId: string;
  isCurrentUser: boolean;
}

export interface LeaderboardResponse {
  dbConfigured: boolean;
  date: string;
  daily: DailyLeaderboardEntry[];
  overall: OverallLeaderboardEntry[];
  dailyTotalPlayers: number;
  overallTotalPlayers: number;
  currentUserDaily: DailyLeaderboardEntry | null;
  currentUserOverall: OverallLeaderboardEntry | null;
}
