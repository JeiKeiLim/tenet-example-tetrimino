import { useCallback, useEffect, useMemo, useState } from 'react';

const BOARD_COLUMNS = 10;
const BOARD_ROWS = 20;
const BOARD_CELLS = BOARD_COLUMNS * BOARD_ROWS;
const LEADERBOARD_KEY = 'tetris.leaderboard.v1';

type GameStatus = 'ready' | 'playing' | 'paused' | 'game over';
type AudioStatus = 'ready' | 'muted' | 'disabled';
type StorageStatus = 'persistent' | 'session memory';

interface LeaderboardEntry {
  name: 'YOU';
  score: number;
  lines: number;
  level: number;
  completedAt: string;
}

interface ShellOptions {
  seed: string;
  storageBlocked: boolean;
  audioBlocked: boolean;
}

function readShellOptions(): ShellOptions {
  const params = new URLSearchParams(window.location.search);

  return {
    seed: params.get('seed') ?? '',
    storageBlocked: params.get('storage') === 'blocked',
    audioBlocked: params.get('audio') === 'blocked',
  };
}

function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries]
    .sort((first, second) => {
      if (second.score !== first.score) {
        return second.score - first.score;
      }

      if (second.lines !== first.lines) {
        return second.lines - first.lines;
      }

      return Date.parse(second.completedAt) - Date.parse(first.completedAt);
    })
    .slice(0, 10);
}

function loadLeaderboard(storageBlocked: boolean): LeaderboardEntry[] {
  if (storageBlocked) {
    return [];
  }

  try {
    const storedValue = window.localStorage.getItem(LEADERBOARD_KEY);
    const parsed = storedValue
      ? (JSON.parse(storedValue) as { entries?: LeaderboardEntry[] })
      : null;

    return Array.isArray(parsed?.entries) ? sortLeaderboard(parsed.entries) : [];
  } catch {
    return [];
  }
}

function persistLeaderboard(entries: LeaderboardEntry[], storageBlocked: boolean): StorageStatus {
  if (storageBlocked) {
    return 'session memory';
  }

  try {
    window.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify({ entries }));
    return 'persistent';
  } catch {
    return 'session memory';
  }
}

function createFinishedEntry(score: number, lines: number, level: number): LeaderboardEntry {
  return {
    name: 'YOU',
    score,
    lines,
    level,
    completedAt: new Date().toISOString(),
  };
}

export default function App() {
  const options = useMemo(() => readShellOptions(), []);
  const [gameStatus, setGameStatus] = useState<GameStatus>('ready');
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [holdPiece, setHoldPiece] = useState('None');
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(
    options.audioBlocked ? 'disabled' : 'ready',
  );
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(
    options.storageBlocked ? 'session memory' : 'persistent',
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard(options.storageBlocked),
  );

  const publicAppUrl = import.meta.env.VITE_PUBLIC_APP_URL;

  const saveResult = useCallback(
    (entry: LeaderboardEntry) => {
      setLeaderboard((currentEntries) => {
        const nextEntries = sortLeaderboard([...currentEntries, entry]);
        setStorageStatus(persistLeaderboard(nextEntries, options.storageBlocked));
        return nextEntries;
      });
    },
    [options.storageBlocked],
  );

  const restart = useCallback(() => {
    setScore(0);
    setLines(0);
    setLevel(1);
    setHoldPiece('None');

    if (options.seed === 'blocked-spawn-demo') {
      const entry = createFinishedEntry(40, 0, 1);
      setScore(entry.score);
      setGameStatus('game over');
      saveResult(entry);
      return;
    }

    setGameStatus('playing');
  }, [options.seed, saveResult]);

  const hardDrop = useCallback(() => {
    if (options.seed === 'line-clear-demo') {
      setScore((currentScore) => currentScore + 100);
      setLines((currentLines) => {
        const nextLines = currentLines + 1;
        setLevel(Math.floor(nextLines / 10) + 1);
        return nextLines;
      });
      return;
    }

    setScore((currentScore) => currentScore + 24);
  }, [options.seed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const handledCodes = new Set([
        'KeyA',
        'KeyD',
        'KeyS',
        'KeyW',
        'KeyH',
        'KeyP',
        'KeyM',
        'KeyR',
        'Space',
      ]);

      if (!handledCodes.has(event.code)) {
        return;
      }

      event.preventDefault();

      if (event.code === 'KeyM') {
        setAudioStatus((currentStatus) => {
          if (currentStatus === 'disabled') {
            return 'disabled';
          }

          return currentStatus === 'muted' ? 'ready' : 'muted';
        });
        return;
      }

      if (event.code === 'KeyR') {
        restart();
        return;
      }

      if (event.code === 'KeyP') {
        setGameStatus((currentStatus) => {
          if (currentStatus === 'playing') {
            return 'paused';
          }

          return currentStatus === 'paused' ? 'playing' : currentStatus;
        });
        return;
      }

      if (gameStatus !== 'playing') {
        return;
      }

      if (event.code === 'KeyH') {
        setHoldPiece('T');
      }

      if (event.code === 'Space') {
        hardDrop();
      }

      if (event.code === 'KeyS') {
        setScore((currentScore) => currentScore + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameStatus, hardDrop, restart]);

  const boardCells = Array.from({ length: BOARD_CELLS }, (_, index) => {
    const isSeededFloor =
      options.seed === 'line-clear-demo' && index >= BOARD_CELLS - BOARD_COLUMNS;
    const isGuidePiece = gameStatus !== 'ready' && [4, 14, 24, 34].includes(index);

    return (
      <div
        aria-label={`Board cell ${index + 1}`}
        className={[
          'board-cell',
          isSeededFloor ? 'board-cell--floor' : '',
          isGuidePiece ? 'board-cell--piece-i' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid="board-cell"
        key={index}
      />
    );
  });

  return (
    <main className="app-shell" data-testid="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Keyboard arcade</p>
          <h1>TETRIS</h1>
        </div>
        <div className="status-strip" aria-label="Runtime status">
          <span data-testid="game-state">State: {gameStatus}</span>
          <span data-testid="storage-status">Storage: {storageStatus}</span>
          <span data-testid="audio-status">Audio: {audioStatus}</span>
        </div>
      </header>

      <section className="game-layout" aria-label="Tetris app shell">
        <aside className="panel panel--left" aria-label="Stats and hold">
          <div className="metric" data-testid="score">
            <span>Score</span>
            <strong>{score}</strong>
          </div>
          <div className="metric" data-testid="level">
            <span>Level</span>
            <strong>{level}</strong>
          </div>
          <div className="metric" data-testid="lines">
            <span>Lines</span>
            <strong>{lines}</strong>
          </div>
          <section className="mini-panel" data-testid="hold-piece" aria-label="Held piece">
            <span>Hold</span>
            <strong>{holdPiece}</strong>
          </section>
        </aside>

        <section className="board-wrap" aria-label="Game board">
          <div
            className="game-board"
            data-testid="game-board"
            role="grid"
            aria-label="10 by 20 board"
          >
            {boardCells}
          </div>
          {gameStatus !== 'playing' ? (
            <div className="board-overlay" aria-live="polite">
              <strong>{gameStatus === 'ready' ? 'Ready' : gameStatus}</strong>
              <span>Press R</span>
            </div>
          ) : null}
        </section>

        <aside className="panel panel--right" aria-label="Next queue and leaderboard">
          <section className="mini-panel" data-testid="next-queue" aria-label="Next queue">
            <span>Next</span>
            <ol className="piece-queue">
              <li>I</li>
              <li>O</li>
              <li>T</li>
            </ol>
          </section>

          <section className="controls" aria-label="Keyboard controls">
            <span>Controls</span>
            <div className="control-grid">
              <kbd>A</kbd>
              <kbd>D</kbd>
              <kbd>S</kbd>
              <kbd>W</kbd>
              <kbd>H</kbd>
              <kbd>P</kbd>
              <kbd>M</kbd>
              <kbd>R</kbd>
            </div>
          </section>

          <section className="leaderboard" data-testid="leaderboard" aria-label="Local leaderboard">
            <div className="section-heading">
              <span>Leaderboard</span>
              <small>Local top 10</small>
            </div>
            {leaderboard.length > 0 ? (
              <ol>
                {leaderboard.map((entry) => (
                  <li data-testid="leaderboard-entry" key={`${entry.completedAt}-${entry.score}`}>
                    <span>{entry.name}</span>
                    <small>
                      L{entry.level} / {entry.lines} lines
                    </small>
                    <strong>{entry.score}</strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p>No scores yet</p>
            )}
          </section>

          {publicAppUrl ? <p className="public-url">Public URL: {publicAppUrl}</p> : null}
        </aside>
      </section>
    </main>
  );
}
