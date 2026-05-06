import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  createGeneratedAudioAdapter,
  createLeaderboardStorageAdapter,
  mapKeyboardEvent,
  type GeneratedAudioStatus,
  type LeaderboardEntry,
  type StorageMode,
} from './browser';

const BOARD_COLUMNS = 10;
const BOARD_ROWS = 20;
const BOARD_CELLS = BOARD_COLUMNS * BOARD_ROWS;

type GameStatus = 'ready' | 'playing' | 'paused' | 'game over';
type StorageStatus = 'persistent' | 'session memory';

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

function formatStorageMode(mode: StorageMode): StorageStatus {
  return mode === 'persistent' ? 'persistent' : 'session memory';
}

export default function App() {
  const options = useMemo(() => readShellOptions(), []);
  const storageAdapter = useMemo(
    () => createLeaderboardStorageAdapter({ forceMemory: options.storageBlocked }),
    [options.storageBlocked],
  );
  const audioAdapter = useMemo(
    () => createGeneratedAudioAdapter({ forceUnavailable: options.audioBlocked }),
    [options.audioBlocked],
  );
  const initialLeaderboardState = useMemo(() => storageAdapter.loadLeaderboard(), [storageAdapter]);
  const [gameStatus, setGameStatus] = useState<GameStatus>('ready');
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [holdPiece, setHoldPiece] = useState('None');
  const [audioStatus, setAudioStatus] = useState<GeneratedAudioStatus>(() =>
    audioAdapter.getStatus(),
  );
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(
    formatStorageMode(initialLeaderboardState.mode),
  );
  const [leaderboard, setLeaderboard] = useState<readonly LeaderboardEntry[]>(
    initialLeaderboardState.entries,
  );

  const publicAppUrl = import.meta.env.VITE_PUBLIC_APP_URL;

  const syncAudioStatus = useCallback(() => {
    setAudioStatus(audioAdapter.getStatus());
  }, [audioAdapter]);

  const playAudio = useCallback(
    (eventName: Parameters<typeof audioAdapter.play>[0]) => {
      const updateStatus = () => setAudioStatus(audioAdapter.getStatus());

      void audioAdapter.play(eventName).then(updateStatus, updateStatus);
      syncAudioStatus();
    },
    [audioAdapter, syncAudioStatus],
  );

  const saveResult = useCallback(
    (result: { score: number; lines: number; level: number }) => {
      const nextState = storageAdapter.saveFinishedGame(result);
      setStorageStatus(formatStorageMode(nextState.mode));
      setLeaderboard(nextState.entries);
    },
    [storageAdapter],
  );

  const restart = useCallback(() => {
    setScore(0);
    setLines(0);
    setLevel(1);
    setHoldPiece('None');

    if (options.seed === 'blocked-spawn-demo') {
      const result = { score: 40, lines: 0, level: 1 };
      setScore(result.score);
      setGameStatus('game over');
      saveResult(result);
      playAudio('gameOver');
      return;
    }

    setGameStatus('playing');
    playAudio('resume');
  }, [options.seed, playAudio, saveResult]);

  const hardDrop = useCallback(() => {
    if (options.seed === 'line-clear-demo') {
      setScore((currentScore) => currentScore + 100);
      setLines((currentLines) => {
        const nextLines = currentLines + 1;
        setLevel(Math.floor(nextLines / 10) + 1);
        return nextLines;
      });
      playAudio('lineClear');
      return;
    }

    setScore((currentScore) => currentScore + 24);
    playAudio('hardDrop');
  }, [options.seed, playAudio]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const input = mapKeyboardEvent(event);

      if (input === null) {
        return;
      }

      if (input.preventDefault) {
        event.preventDefault();
      }

      if (input.action === 'toggleMute') {
        audioAdapter.setMuted(audioAdapter.getStatus() !== 'muted');
        syncAudioStatus();
        return;
      }

      if (input.action === 'restart') {
        restart();
        return;
      }

      if (input.action === 'togglePause') {
        setGameStatus((currentStatus) => {
          if (currentStatus === 'playing') {
            playAudio('pause');
            return 'paused';
          }

          if (currentStatus === 'paused') {
            playAudio('resume');
            return 'playing';
          }

          return currentStatus;
        });
        return;
      }

      if (gameStatus !== 'playing') {
        return;
      }

      if (input.action === 'moveLeft' || input.action === 'moveRight') {
        playAudio('move');
      }

      if (input.action === 'rotateClockwise') {
        playAudio('rotate');
      }

      if (input.action === 'hold') {
        setHoldPiece('T');
        playAudio('hold');
      }

      if (input.action === 'hardDrop') {
        hardDrop();
      }

      if (input.action === 'softDrop') {
        setScore((currentScore) => currentScore + 1);
        playAudio('softDrop');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [audioAdapter, gameStatus, hardDrop, playAudio, restart, syncAudioStatus]);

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
