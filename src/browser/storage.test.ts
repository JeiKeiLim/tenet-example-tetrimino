import { describe, expect, test } from 'vitest';

import {
  HIGH_SCORE_KEY,
  LEADERBOARD_KEY,
  MAX_LEADERBOARD_ENTRIES,
  createLeaderboardStorageAdapter,
  type LeaderboardEntry,
  type LeaderboardState,
  type ScoreRecord,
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
    expectExactScoreRecord(state.highScore, scoreRecord(100, 4, '2026-05-06T11:00:00.000Z'));
    expect(state.entries.at(-1)?.score).toBe(30);
  });

  test('saveFinishedGame repeatedly maintains a persisted top-10 sorted by score, lines, and recency', () => {
    const storage = memoryStorage();
    storage.setItem(
      LEADERBOARD_KEY,
      JSON.stringify({
        entries: [
          entry(400, 0, '2026-05-06T03:00:00.000Z'),
          entry(900, 5, '2026-05-06T07:00:00.000Z'),
          entry(700, 4, '2026-05-06T10:00:00.000Z'),
          entry(1200, 0, '2026-05-06T08:00:00.000Z'),
          entry(900, 2, '2026-05-06T12:00:00.000Z'),
          entry(500, 7, '2026-05-06T04:00:00.000Z'),
          entry(700, 15, '2026-05-06T06:00:00.000Z'),
          entry(850, 3, '2026-05-06T09:00:00.000Z'),
          entry(900, 5, '2026-05-06T10:00:00.000Z'),
          entry(300, 3, '2026-05-06T02:00:00.000Z'),
          entry(800, 1, '2026-05-06T05:00:00.000Z'),
          entry(600, 10, '2026-05-06T01:00:00.000Z'),
        ],
      }),
    );
    const adapter = createLeaderboardStorageAdapter({
      storage,
      now: nextDate(['2026-05-06T11:00:00.000Z', '2026-05-06T13:00:00.000Z']),
    });

    adapter.saveFinishedGame({ score: 900, lines: 5, level: 4 });
    const saved = adapter.saveFinishedGame({ score: 700, lines: 20, level: 6 });
    const expectedEntries = [
      entry(1200, 0, '2026-05-06T08:00:00.000Z'),
      entry(900, 5, '2026-05-06T11:00:00.000Z', 4),
      entry(900, 5, '2026-05-06T10:00:00.000Z'),
      entry(900, 5, '2026-05-06T07:00:00.000Z'),
      entry(900, 2, '2026-05-06T12:00:00.000Z'),
      entry(850, 3, '2026-05-06T09:00:00.000Z'),
      entry(800, 1, '2026-05-06T05:00:00.000Z'),
      entry(700, 20, '2026-05-06T13:00:00.000Z', 6),
      entry(700, 15, '2026-05-06T06:00:00.000Z'),
      entry(700, 4, '2026-05-06T10:00:00.000Z'),
    ];

    expect(saved.mode).toBe('persistent');
    expect(saved.entries).toHaveLength(MAX_LEADERBOARD_ENTRIES);
    expect(saved.entries).toEqual(expectedEntries);
    expectExactScoreRecord(saved.highScore, scoreRecord(1200, 0, '2026-05-06T08:00:00.000Z'));
    expect(readPersistedEntries(storage)).toEqual(expectedEntries);
    expectExactScoreRecord(
      readPersistedHighScore(storage),
      scoreRecord(1200, 0, '2026-05-06T08:00:00.000Z'),
    );
  });

  test('saved leaderboard entries reload from persistent storage and reset to an empty browser store', () => {
    const storage = memoryStorage();
    const adapter = createLeaderboardStorageAdapter({
      storage,
      now: nextDate(['2026-05-06T15:00:00.000Z', '2026-05-06T16:00:00.000Z']),
    });

    adapter.saveFinishedGame({ score: 700, lines: 5, level: 2 });
    adapter.saveFinishedGame({ score: 1200, lines: 3, level: 3 });

    const reloaded = createLeaderboardStorageAdapter({ storage }).loadLeaderboard();

    expect(reloaded.mode).toBe('persistent');
    expect(reloaded.entries).toEqual([
      entry(1200, 3, '2026-05-06T16:00:00.000Z', 3),
      entry(700, 5, '2026-05-06T15:00:00.000Z', 2),
    ]);
    expectExactScoreRecord(reloaded.highScore, scoreRecord(1200, 3, '2026-05-06T16:00:00.000Z', 3));

    const cleared = createLeaderboardStorageAdapter({ storage }).clearLeaderboard();
    const afterResetReload = createLeaderboardStorageAdapter({ storage }).loadLeaderboard();

    expect(cleared.entries).toEqual([]);
    expect(cleared.highScore).toBeNull();
    expect(afterResetReload.entries).toEqual([]);
    expect(afterResetReload.highScore).toBeNull();
    expect(storage.getItem(LEADERBOARD_KEY)).toBeNull();
    expect(storage.getItem(HIGH_SCORE_KEY)).toBeNull();
  });

  test('keeps the original high score after a lower save and updates it after a higher save', () => {
    const storage = memoryStorage();
    const adapter = createLeaderboardStorageAdapter({
      storage,
      now: nextDate([
        '2026-05-06T10:00:00.000Z',
        '2026-05-06T11:00:00.000Z',
        '2026-05-06T12:00:00.000Z',
      ]),
    });

    const first = adapter.saveFinishedGame({ score: 1000, lines: 8, level: 3 });
    const lower = adapter.saveFinishedGame({ score: 300, lines: 12, level: 4 });
    const higher = adapter.saveFinishedGame({ score: 1500, lines: 6, level: 5 });
    const storedHighScore = JSON.parse(storage.getItem(HIGH_SCORE_KEY) ?? '{}') as unknown;

    expectExactScoreRecord(first.highScore, scoreRecord(1000, 8, '2026-05-06T10:00:00.000Z', 3));
    expectExactScoreRecord(lower.highScore, scoreRecord(1000, 8, '2026-05-06T10:00:00.000Z', 3));
    expectExactScoreRecord(higher.highScore, scoreRecord(1500, 6, '2026-05-06T12:00:00.000Z', 5));
    expectExactScoreRecord(
      adapter.loadHighScore(),
      scoreRecord(1500, 6, '2026-05-06T12:00:00.000Z', 5),
    );
    expectExactScoreRecord(storedHighScore, scoreRecord(1500, 6, '2026-05-06T12:00:00.000Z', 5));
  });

  test.each([
    ['storage is missing', () => null, { loadMode: 'memory', saveMode: 'memory' }],
    [
      'persisted JSON is malformed',
      () => {
        const storage = memoryStorage();
        storage.setItem(LEADERBOARD_KEY, '{"entries":');
        storage.setItem(HIGH_SCORE_KEY, '{"score":');
        return storage;
      },
      { loadMode: 'memory', saveMode: 'memory' },
    ],
    [
      'getItem throws',
      () => throwingStorage({ throwOnGet: true }),
      { loadMode: 'memory', saveMode: 'memory' },
    ],
    [
      'setItem throws',
      () => throwingStorage({ throwOnSet: true }),
      { loadMode: 'persistent', saveMode: 'memory' },
    ],
    [
      'removeItem throws',
      () => throwingStorage({ throwOnRemove: true }),
      { loadMode: 'persistent', saveMode: 'persistent' },
    ],
  ] satisfies readonly [
    string,
    () => StorageLike | null,
    { readonly loadMode: LeaderboardState['mode']; readonly saveMode: LeaderboardState['mode'] },
  ][])(
    'keeps all public methods non-throwing and falls back to session memory when %s',
    (_name, createStorage, expected) => {
      const adapter = createLeaderboardStorageAdapter({
        storage: createStorage(),
        now: () => new Date('2026-05-06T14:00:00.000Z'),
      });
      let loaded!: LeaderboardState;
      let loadedHighScore: unknown;
      let saved!: LeaderboardState;
      let cleared!: LeaderboardState;

      expect(() => {
        loaded = adapter.loadLeaderboard();
      }).not.toThrow();
      expect(() => {
        loadedHighScore = adapter.loadHighScore();
      }).not.toThrow();
      expect(() => {
        saved = adapter.saveFinishedGame({ score: 321, lines: 2, level: 1 });
      }).not.toThrow();
      expect(() => {
        cleared = adapter.clearLeaderboard();
      }).not.toThrow();
      expect(() => adapter.getMode()).not.toThrow();

      expect(loaded.mode).toBe(expected.loadMode);
      expect(loadedHighScore).toBeNull();
      expect(saved.mode).toBe(expected.saveMode);
      expect(saved.entries[0]).toMatchObject({
        name: 'YOU',
        score: 321,
        lines: 2,
        level: 1,
      });
      expect(cleared.mode).toBe('memory');
      expect(cleared.entries).toEqual([]);
      expect(cleared.highScore).toBeNull();
      expect(adapter.getMode()).toBe('memory');
    },
  );

  test('persists high score separately while clearing both browser score stores', () => {
    const storage = memoryStorage();
    const adapter = createLeaderboardStorageAdapter({
      storage,
      now: () => new Date('2026-05-06T12:00:00.000Z'),
    });

    const saved = adapter.saveFinishedGame({ score: 500, lines: 4, level: 1 });
    const storedHighScore = JSON.parse(storage.getItem(HIGH_SCORE_KEY) ?? '{}') as unknown;
    const expectedHighScore = scoreRecord(500, 4, '2026-05-06T12:00:00.000Z');

    expectExactScoreRecord(saved.highScore, expectedHighScore);
    expectExactScoreRecord(storedHighScore, expectedHighScore);

    const cleared = adapter.clearLeaderboard();

    expect(cleared.entries).toEqual([]);
    expect(cleared.highScore).toBeNull();
    expect(storage.getItem(LEADERBOARD_KEY)).toBeNull();
    expect(storage.getItem(HIGH_SCORE_KEY)).toBeNull();
  });
});

function entry(score: number, lines: number, completedAt: string, level = 1): LeaderboardEntry {
  return {
    name: 'YOU',
    score,
    lines,
    level,
    completedAt,
  };
}

function scoreRecord(score: number, lines: number, completedAt: string, level = 1): ScoreRecord {
  return {
    score,
    lines,
    level,
    completedAt,
  };
}

function expectExactScoreRecord(value: unknown, expected: ScoreRecord): void {
  expect(value).toEqual(expected);
  expect(Object.keys(value as Record<string, unknown>).sort()).toEqual([
    'completedAt',
    'level',
    'lines',
    'score',
  ]);
}

function nextDate(timestamps: readonly string[]): () => Date {
  let index = 0;
  const fallbackTimestamp = timestamps[0] ?? '1970-01-01T00:00:00.000Z';

  return () => {
    const timestamp = timestamps[index] ?? timestamps[timestamps.length - 1] ?? fallbackTimestamp;
    index += 1;

    return new Date(timestamp);
  };
}

function readPersistedEntries(storage: StorageLike): readonly LeaderboardEntry[] {
  const persisted = JSON.parse(storage.getItem(LEADERBOARD_KEY) ?? '{}') as {
    readonly entries?: readonly LeaderboardEntry[];
  };

  return persisted.entries ?? [];
}

function readPersistedHighScore(storage: StorageLike): unknown {
  return JSON.parse(storage.getItem(HIGH_SCORE_KEY) ?? 'null') as unknown;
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
  readonly throwOnRemove?: boolean;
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
    removeItem: () => {
      if (options.throwOnRemove) {
        throw new Error('localStorage remove blocked');
      }
    },
  };
}
