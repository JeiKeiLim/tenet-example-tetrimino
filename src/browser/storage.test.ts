import { describe, expect, test } from 'vitest';

import {
  HIGH_SCORE_KEY,
  LEADERBOARD_KEY,
  createLeaderboardStorageAdapter,
  type LeaderboardEntry,
  type StorageLike,
} from './storage';

describe('leaderboard storage adapter', () => {
  test('falls back to memory when localStorage reads throw and still saves the game result', () => {
    const storage = throwingStorage({ throwOnGet: true });
    const adapter = createLeaderboardStorageAdapter({ storage });

    const loaded = adapter.loadLeaderboard();
    const saved = adapter.saveFinishedGame({ score: 1200, lines: 8, level: 2 });

    expect(loaded.mode).toBe('memory');
    expect(saved.mode).toBe('memory');
    expect(saved.entries).toHaveLength(1);
    expect(saved.entries[0]).toMatchObject({
      name: 'YOU',
      score: 1200,
      lines: 8,
      level: 2,
    });
    expect(saved.highScore?.score).toBe(1200);
  });

  test('falls back to memory when localStorage writes throw without losing the saved result', () => {
    const storage = throwingStorage({ throwOnSet: true });
    const adapter = createLeaderboardStorageAdapter({ storage });

    const saved = adapter.saveFinishedGame({ score: 240, lines: 3, level: 1 });

    expect(saved.mode).toBe('memory');
    expect(saved.entries).toHaveLength(1);
    expect(saved.entries[0]?.score).toBe(240);
    expect(adapter.loadHighScore()?.score).toBe(240);
  });

  test('loads a leaderboard sorted by score, lines, and recency with a maximum of 10 entries', () => {
    const storage = memoryStorage();
    storage.setItem(
      LEADERBOARD_KEY,
      JSON.stringify({
        entries: [
          entry(90, 10, '2026-05-06T10:00:00.000Z'),
          entry(100, 2, '2026-05-06T10:00:00.000Z'),
          entry(100, 4, '2026-05-06T09:00:00.000Z'),
          entry(100, 4, '2026-05-06T11:00:00.000Z'),
          entry(80, 0, '2026-05-06T10:00:00.000Z'),
          entry(70, 0, '2026-05-06T10:00:00.000Z'),
          entry(60, 0, '2026-05-06T10:00:00.000Z'),
          entry(50, 0, '2026-05-06T10:00:00.000Z'),
          entry(40, 0, '2026-05-06T10:00:00.000Z'),
          entry(30, 0, '2026-05-06T10:00:00.000Z'),
          entry(20, 0, '2026-05-06T10:00:00.000Z'),
          entry(10, 0, '2026-05-06T10:00:00.000Z'),
        ],
      }),
    );

    const state = createLeaderboardStorageAdapter({ storage }).loadLeaderboard();

    expect(state.mode).toBe('persistent');
    expect(state.entries).toHaveLength(10);
    expect(state.entries[0]).toMatchObject({
      score: 100,
      lines: 4,
      completedAt: '2026-05-06T11:00:00.000Z',
    });
    expect(state.entries[1]).toMatchObject({
      score: 100,
      lines: 4,
      completedAt: '2026-05-06T09:00:00.000Z',
    });
    expect(state.entries.at(-1)?.score).toBe(30);
  });

  test('persists high score separately while clearing both browser score stores', () => {
    const storage = memoryStorage();
    const adapter = createLeaderboardStorageAdapter({
      storage,
      now: () => new Date('2026-05-06T12:00:00.000Z'),
    });

    const saved = adapter.saveFinishedGame({ score: 500, lines: 4, level: 1 });
    const storedHighScore = JSON.parse(storage.getItem(HIGH_SCORE_KEY) ?? '{}') as unknown;

    expect(saved.highScore).toMatchObject({ score: 500, lines: 4, level: 1 });
    expect(storedHighScore).toMatchObject({
      score: 500,
      lines: 4,
      level: 1,
    });

    const cleared = adapter.clearLeaderboard();

    expect(cleared.entries).toEqual([]);
    expect(cleared.highScore).toBeNull();
    expect(storage.getItem(LEADERBOARD_KEY)).toBeNull();
    expect(storage.getItem(HIGH_SCORE_KEY)).toBeNull();
  });
});

function entry(score: number, lines: number, completedAt: string): LeaderboardEntry {
  return {
    name: 'YOU',
    score,
    lines,
    level: 1,
    completedAt,
  };
}

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();

  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

function throwingStorage(options: {
  readonly throwOnGet?: boolean;
  readonly throwOnSet?: boolean;
}): StorageLike {
  return {
    getItem: () => {
      if (options.throwOnGet) {
        throw new Error('localStorage read blocked');
      }

      return null;
    },
    setItem: () => {
      if (options.throwOnSet) {
        throw new Error('localStorage write blocked');
      }
    },
    removeItem: () => undefined,
  };
}
