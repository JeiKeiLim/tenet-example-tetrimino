import type { FinishedGame } from '../game';

export const HIGH_SCORE_KEY = 'tetris.highScore.v1';
export const LEADERBOARD_KEY = 'tetris.leaderboard.v1';
export const MAX_LEADERBOARD_ENTRIES = 10;

export type StorageMode = 'persistent' | 'memory';

export interface ScoreRecord {
  readonly score: number;
  readonly lines: number;
  readonly level: number;
  readonly completedAt: string;
}

export interface LeaderboardEntry extends ScoreRecord {
  readonly name: 'YOU';
}

export interface LeaderboardState {
  readonly highScore: ScoreRecord | null;
  readonly entries: readonly LeaderboardEntry[];
  readonly mode: StorageMode;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LeaderboardStorageOptions {
  readonly storage?: StorageLike | null;
  readonly forceMemory?: boolean;
  readonly now?: () => Date;
}

export interface LeaderboardStorageAdapter {
  loadLeaderboard(): LeaderboardState;
  loadHighScore(): ScoreRecord | null;
  saveFinishedGame(result: FinishedGame): LeaderboardState;
  clearLeaderboard(): LeaderboardState;
  getMode(): StorageMode;
}

interface MutableLeaderboardSnapshot {
  highScore: ScoreRecord | null;
  entries: LeaderboardEntry[];
}

export function createLeaderboardStorageAdapter(
  options: LeaderboardStorageOptions = {},
): LeaderboardStorageAdapter {
  let mode: StorageMode = options.forceMemory ? 'memory' : 'persistent';
  let memorySnapshot: MutableLeaderboardSnapshot = {
    highScore: null,
    entries: [],
  };

  const getStorage = () => {
    if (mode === 'memory' || options.forceMemory) {
      return null;
    }

    return options.storage === undefined ? getBrowserLocalStorage() : options.storage;
  };

  const getState = (): LeaderboardState => {
    if (mode === 'memory') {
      return snapshotToState(memorySnapshot, mode);
    }

    const storage = getStorage();

    if (storage === null) {
      mode = 'memory';
      return snapshotToState(memorySnapshot, mode);
    }

    try {
      const entries = parseLeaderboardPayload(storage.getItem(LEADERBOARD_KEY));
      const storedHighScore = parseScoreRecord(storage.getItem(HIGH_SCORE_KEY));
      const highScore = chooseHighScore(storedHighScore, entries);
      const snapshot = {
        highScore,
        entries,
      };

      memorySnapshot = cloneSnapshot(snapshot);
      return snapshotToState(snapshot, mode);
    } catch {
      mode = 'memory';
      return snapshotToState(memorySnapshot, mode);
    }
  };

  const persistState = (snapshot: MutableLeaderboardSnapshot): LeaderboardState => {
    memorySnapshot = cloneSnapshot(snapshot);

    if (mode === 'memory') {
      return snapshotToState(memorySnapshot, mode);
    }

    const storage = getStorage();

    if (storage === null) {
      mode = 'memory';
      return snapshotToState(memorySnapshot, mode);
    }

    try {
      storage.setItem(LEADERBOARD_KEY, JSON.stringify({ entries: snapshot.entries }));

      if (snapshot.highScore === null) {
        storage.removeItem(HIGH_SCORE_KEY);
      } else {
        storage.setItem(HIGH_SCORE_KEY, JSON.stringify(toScoreRecord(snapshot.highScore)));
      }

      return snapshotToState(memorySnapshot, mode);
    } catch {
      mode = 'memory';
      return snapshotToState(memorySnapshot, mode);
    }
  };

  return {
    loadLeaderboard: getState,
    loadHighScore: () => getState().highScore,
    saveFinishedGame: (result) => {
      const current = getState();
      const entry = createFinishedEntry(result, options.now);
      const entries = sortLeaderboard([...current.entries, entry]);
      const highScore = chooseHighScore(current.highScore, entries);

      return persistState({
        highScore,
        entries,
      });
    },
    clearLeaderboard: () => {
      const emptySnapshot = {
        highScore: null,
        entries: [],
      };
      memorySnapshot = cloneSnapshot(emptySnapshot);

      if (mode === 'memory') {
        return snapshotToState(memorySnapshot, mode);
      }

      const storage = getStorage();

      if (storage === null) {
        mode = 'memory';
        return snapshotToState(memorySnapshot, mode);
      }

      try {
        storage.removeItem(LEADERBOARD_KEY);
        storage.removeItem(HIGH_SCORE_KEY);
      } catch {
        mode = 'memory';
      }

      return snapshotToState(memorySnapshot, mode);
    },
    getMode: () => mode,
  };
}

export function sortLeaderboard(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries]
    .filter(isLeaderboardEntry)
    .sort((first, second) => compareScoreRecords(first, second))
    .slice(0, MAX_LEADERBOARD_ENTRIES);
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function parseLeaderboardPayload(value: string | null): LeaderboardEntry[] {
  if (value === null) {
    return [];
  }

  const parsed = JSON.parse(value) as unknown;

  if (!isRecord(parsed) || !Array.isArray(parsed.entries)) {
    return [];
  }

  return sortLeaderboard(parsed.entries.filter(isLeaderboardEntry));
}

function parseScoreRecord(value: string | null): ScoreRecord | null {
  if (value === null) {
    return null;
  }

  const parsed = JSON.parse(value) as unknown;

  return isScoreRecord(parsed) ? toScoreRecord(parsed) : null;
}

function createFinishedEntry(
  result: FinishedGame,
  now: (() => Date) | undefined,
): LeaderboardEntry {
  return {
    name: 'YOU',
    score: normalizeInteger(result.score, 0),
    lines: normalizeInteger(result.lines, 0),
    level: normalizeInteger(result.level, 1),
    completedAt: createTimestamp(now),
  };
}

function createTimestamp(now: (() => Date) | undefined): string {
  try {
    return (now?.() ?? new Date()).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

function chooseHighScore(
  highScore: ScoreRecord | null,
  entries: readonly LeaderboardEntry[],
): ScoreRecord | null {
  const candidates = [highScore, ...entries].filter(isScoreRecord).map(toScoreRecord);
  return candidates.sort((first, second) => compareScoreRecords(first, second))[0] ?? null;
}

function compareScoreRecords(first: ScoreRecord, second: ScoreRecord): number {
  if (second.score !== first.score) {
    return second.score - first.score;
  }

  if (second.lines !== first.lines) {
    return second.lines - first.lines;
  }

  return Date.parse(second.completedAt) - Date.parse(first.completedAt);
}

function snapshotToState(
  snapshot: MutableLeaderboardSnapshot,
  stateMode: StorageMode,
): LeaderboardState {
  return {
    highScore: snapshot.highScore === null ? null : toScoreRecord(snapshot.highScore),
    entries: snapshot.entries.map((entry) => ({ ...entry })),
    mode: stateMode,
  };
}

function cloneSnapshot(snapshot: MutableLeaderboardSnapshot): MutableLeaderboardSnapshot {
  return {
    highScore: snapshot.highScore === null ? null : toScoreRecord(snapshot.highScore),
    entries: snapshot.entries.map((entry) => ({ ...entry })),
  };
}

function toScoreRecord(record: ScoreRecord): ScoreRecord {
  return {
    score: record.score,
    lines: record.lines,
    level: record.level,
    completedAt: record.completedAt,
  };
}

function isLeaderboardEntry(value: unknown): value is LeaderboardEntry {
  return isScoreRecord(value) && isRecord(value) && value.name === 'YOU';
}

function isScoreRecord(value: unknown): value is ScoreRecord {
  if (!isRecord(value)) {
    return false;
  }

  const { score, lines, level, completedAt } = value;

  return (
    typeof score === 'number' &&
    Number.isInteger(score) &&
    score >= 0 &&
    typeof lines === 'number' &&
    Number.isInteger(lines) &&
    lines >= 0 &&
    typeof level === 'number' &&
    Number.isInteger(level) &&
    level >= 1 &&
    typeof completedAt === 'string' &&
    Number.isFinite(Date.parse(completedAt))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeInteger(value: number, minimum: number): number {
  return Number.isFinite(value) ? Math.max(minimum, Math.trunc(value)) : minimum;
}
