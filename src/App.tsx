import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Volume2, VolumeX } from 'lucide-react';

import {
  createGeneratedAudioAdapter,
  createLeaderboardStorageAdapter,
  getKeyboardRepeatTiming,
  mapKeyboardEvent,
  type GeneratedAudioStatus,
  type KeyboardAction,
  type LeaderboardEntry,
  type ScoreRecord,
  type StorageMode,
} from './browser';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  createBoardWithCells,
  createGame,
  createReadyGame,
  getPieceCells,
  getTetromino,
  reduceGame,
  type BoardCell,
  type EngineEventName,
  type GameCommand,
  type GameOptions,
  type GameState,
  type TetrominoType,
} from './game';
import { readShellOptionsFromSearch, type DemoSeed } from './shellOptions';

type StorageStatus = 'persistent' | 'session memory';
type FrameHandle = number;
type RepeatingAction = Extract<KeyboardAction, 'moveLeft' | 'moveRight' | 'softDrop'>;
type RenderedCellKind = 'empty' | 'locked' | 'ghost' | 'active';

interface HeldInput {
  readonly action: RepeatingAction;
  nextAtMs: number;
  readonly repeatMs: number;
}

interface RenderedCell {
  readonly type: BoardCell;
  readonly ghost: TetrominoType | null;
  readonly kind: RenderedCellKind;
}

const EMPTY_PREVIEW_QUEUE: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z'];
const FALLBACK_FRAME_MS = 16;
const MAX_FRAME_DELTA_MS = 250;

function createDemoOptions(seed: DemoSeed): GameOptions {
  if (seed === 'line-clear-demo') {
    return {
      board: createBoardWithCells(
        Array.from({ length: BOARD_WIDTH }, (_, x) => ({ x, y: BOARD_HEIGHT - 1 }))
          .filter((cell) => ![3, 4, 5, 6].includes(cell.x))
          .map((cell) => ({ ...cell, type: 'Z' as const })),
      ),
      pieceSequence: ['I', 'T', 'O', 'L', 'J', 'S', 'Z'],
      seed,
    };
  }

  if (seed === 'blocked-spawn-demo') {
    return {
      board: createBoardWithCells([{ x: 4, y: 0, type: 'Z' }]),
      pieceSequence: ['T', 'I', 'O', 'L', 'J', 'S', 'Z'],
      seed,
    };
  }

  return { seed: 'arcade' };
}

function formatStorageMode(mode: StorageMode): StorageStatus {
  return mode === 'persistent' ? 'persistent' : 'session memory';
}

function formatStatus(status: GameState['status']): string {
  return status === 'game over' ? 'game over' : status;
}

function statusTitle(status: GameState['status']): string {
  if (status === 'game over') {
    return 'Game Over';
  }

  return status[0]?.toUpperCase() + status.slice(1);
}

function gameCommandForAction(action: KeyboardAction): GameCommand | null {
  switch (action) {
    case 'moveLeft':
      return { type: 'moveLeft' };
    case 'moveRight':
      return { type: 'moveRight' };
    case 'softDrop':
      return { type: 'softDrop' };
    case 'rotateClockwise':
      return { type: 'rotateClockwise' };
    case 'hardDrop':
      return { type: 'hardDrop' };
    case 'hold':
      return { type: 'hold' };
    default:
      return null;
  }
}

function isRepeatingAction(action: KeyboardAction): action is RepeatingAction {
  return action === 'moveLeft' || action === 'moveRight' || action === 'softDrop';
}

function reduceGameCommands(state: GameState, commands: readonly GameCommand[]): GameState {
  let nextState = state;
  const events: EngineEventName[] = [];

  for (const command of commands) {
    nextState = reduceGame(nextState, command);
    events.push(...nextState.events);
  }

  return events.length > 0 ? { ...nextState, events } : nextState;
}

function createRenderedCells(game: GameState): RenderedCell[] {
  const cells: RenderedCell[] = game.board.flatMap((row) =>
    row.map((type) => ({
      type,
      ghost: null,
      kind: type === null ? 'empty' : 'locked',
    })),
  );

  if (game.ghost !== null && game.active !== null) {
    for (const cell of getPieceCells(game.ghost)) {
      if (isVisibleCell(cell.x, cell.y) && cells[cell.y * BOARD_WIDTH + cell.x]?.type === null) {
        cells[cell.y * BOARD_WIDTH + cell.x] = {
          type: null,
          ghost: game.ghost.type,
          kind: 'ghost',
        };
      }
    }
  }

  if (game.active !== null) {
    for (const cell of getPieceCells(game.active)) {
      if (isVisibleCell(cell.x, cell.y)) {
        cells[cell.y * BOARD_WIDTH + cell.x] = {
          type: game.active.type,
          ghost: null,
          kind: 'active',
        };
      }
    }
  }

  return cells;
}

function isVisibleCell(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT;
}

function cellClassName(cell: RenderedCell): string {
  const classes = ['board-cell'];
  const piece = cell.type ?? cell.ghost;

  if (cell.type !== null) {
    classes.push('board-cell--filled');
  }

  if (cell.kind === 'active') {
    classes.push('board-cell--active');
  }

  if (cell.kind === 'locked') {
    classes.push('board-cell--locked');
  }

  if (cell.ghost !== null) {
    classes.push('board-cell--ghost');
  }

  if (piece !== null) {
    classes.push(`piece-${piece.toLowerCase()}`);
  }

  return classes.join(' ');
}

function requestFrame(callback: FrameRequestCallback): FrameHandle {
  if (typeof window.requestAnimationFrame === 'function') {
    return window.requestAnimationFrame(callback);
  }

  return window.setTimeout(() => callback(window.performance.now()), FALLBACK_FRAME_MS);
}

function cancelFrame(handle: FrameHandle): void {
  if (typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(handle);
    return;
  }

  window.clearTimeout(handle);
}

export default function App() {
  const options = useMemo(
    () => readShellOptionsFromSearch(window.location.search, import.meta.env),
    [],
  );
  const gameOptions = useMemo(() => createDemoOptions(options.seed), [options.seed]);
  const storageAdapter = useMemo(
    () => createLeaderboardStorageAdapter({ forceMemory: options.storageBlocked }),
    [options.storageBlocked],
  );
  const audioAdapter = useMemo(
    () => createGeneratedAudioAdapter({ forceUnavailable: options.audioBlocked }),
    [options.audioBlocked],
  );
  const initialLeaderboardState = useMemo(() => storageAdapter.loadLeaderboard(), [storageAdapter]);
  const initialGame = useMemo(() => createReadyGame(gameOptions), [gameOptions]);
  const [game, setGame] = useState<GameState>(initialGame);
  const [audioStatus, setAudioStatus] = useState<GeneratedAudioStatus>(() =>
    audioAdapter.getStatus(),
  );
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(
    formatStorageMode(initialLeaderboardState.mode),
  );
  const [leaderboard, setLeaderboard] = useState<readonly LeaderboardEntry[]>(
    initialLeaderboardState.entries,
  );
  const [highScore, setHighScore] = useState<ScoreRecord | null>(initialLeaderboardState.highScore);
  const gameRef = useRef(game);
  const heldInputsRef = useRef(new Map<string, HeldInput>());
  const lastFrameAtRef = useRef<number | null>(null);
  const savedFinalResultRef = useRef(false);
  const playedEventsForStateRef = useRef<GameState | null>(null);
  const publicAppUrl = import.meta.env.VITE_PUBLIC_APP_URL;

  const updateGame = useCallback((updater: (current: GameState) => GameState) => {
    setGame((current) => {
      const next = updater(current);
      gameRef.current = next;
      return next;
    });
  }, []);

  const syncAudioStatus = useCallback(() => {
    setAudioStatus(audioAdapter.getStatus());
  }, [audioAdapter]);

  const playAudio = useCallback(
    (eventName: EngineEventName) => {
      const updateStatus = () => setAudioStatus(audioAdapter.getStatus());

      void audioAdapter.play(eventName).then(updateStatus, updateStatus);
    },
    [audioAdapter],
  );

  const applyCommands = useCallback(
    (commands: readonly GameCommand[]) => {
      if (commands.length === 0) {
        return;
      }

      updateGame((current) => reduceGameCommands(current, commands));
    },
    [updateGame],
  );

  const restartGame = useCallback(() => {
    heldInputsRef.current.clear();
    savedFinalResultRef.current = false;
    lastFrameAtRef.current = null;
    updateGame(() => createGame(gameOptions));
  }, [gameOptions, updateGame]);

  const togglePause = useCallback(() => {
    heldInputsRef.current.clear();
    updateGame((current) => {
      if (current.status === 'playing') {
        lastFrameAtRef.current = null;
        return reduceGame(current, { type: 'pause' });
      }

      if (current.status === 'paused') {
        lastFrameAtRef.current = null;
        return reduceGame(current, { type: 'resume' });
      }

      return current;
    });
  }, [updateGame]);

  const toggleMute = useCallback(() => {
    audioAdapter.setMuted(audioAdapter.getStatus() !== 'muted');
    syncAudioStatus();
  }, [audioAdapter, syncAudioStatus]);

  const clearLeaderboard = useCallback(() => {
    if (leaderboard.length === 0 && highScore === null) {
      return;
    }

    const confirmed = window.confirm('Clear local leaderboard and high score?');

    if (!confirmed) {
      return;
    }

    const nextState = storageAdapter.clearLeaderboard();
    setStorageStatus(formatStorageMode(nextState.mode));
    setLeaderboard(nextState.entries);
    setHighScore(nextState.highScore);
  }, [highScore, leaderboard.length, storageAdapter]);

  const collectHeldInputCommands = useCallback((timestamp: number): GameCommand[] => {
    const commands: GameCommand[] = [];

    for (const heldInput of heldInputsRef.current.values()) {
      if (timestamp < heldInput.nextAtMs) {
        continue;
      }

      const repeatCount = Math.min(
        4,
        Math.floor((timestamp - heldInput.nextAtMs) / heldInput.repeatMs) + 1,
      );
      heldInput.nextAtMs += repeatCount * heldInput.repeatMs;

      for (let index = 0; index < repeatCount; index += 1) {
        const command = gameCommandForAction(heldInput.action);

        if (command !== null) {
          commands.push(command);
        }
      }
    }

    return commands;
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    if (playedEventsForStateRef.current === game) {
      return;
    }

    playedEventsForStateRef.current = game;

    for (const eventName of game.events) {
      playAudio(eventName);
    }
  }, [game, playAudio]);

  useEffect(() => {
    if (game.status !== 'game over' || game.finalResult === null || savedFinalResultRef.current) {
      return;
    }

    savedFinalResultRef.current = true;
    const nextState = storageAdapter.saveFinishedGame(game.finalResult);
    setStorageStatus(formatStorageMode(nextState.mode));
    setLeaderboard(nextState.entries);
    setHighScore(nextState.highScore);
  }, [game.finalResult, game.status, storageAdapter]);

  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const input = mapKeyboardEvent(event);

      if (input === null) {
        return;
      }

      if (input.preventDefault) {
        event.preventDefault();
      }

      if (input.action === 'toggleMute') {
        toggleMute();
        return;
      }

      if (input.action === 'togglePause') {
        togglePause();
        return;
      }

      if (input.action === 'restart') {
        restartGame();
        return;
      }

      if (gameRef.current.status !== 'playing') {
        return;
      }

      const command = gameCommandForAction(input.action);

      if (command === null) {
        return;
      }

      if (isRepeatingAction(input.action)) {
        const timing = getKeyboardRepeatTiming(input.action);

        if (timing !== null && !heldInputsRef.current.has(event.code)) {
          heldInputsRef.current.set(event.code, {
            action: input.action,
            nextAtMs: window.performance.now() + Math.max(timing.initialDelayMs, timing.repeatMs),
            repeatMs: timing.repeatMs,
          });
        }
      }

      if (!event.repeat) {
        applyCommands([command]);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      heldInputsRef.current.delete(event.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [applyCommands, restartGame, toggleMute, togglePause]);

  useEffect(() => {
    if (game.status !== 'playing') {
      lastFrameAtRef.current = null;
      return undefined;
    }

    let frameHandle: FrameHandle | null = null;

    const frame = (timestamp: number) => {
      if (gameRef.current.status !== 'playing') {
        lastFrameAtRef.current = null;
        return;
      }

      const lastFrameAt = lastFrameAtRef.current ?? timestamp;
      const deltaMs = Math.min(Math.max(0, timestamp - lastFrameAt), MAX_FRAME_DELTA_MS);
      lastFrameAtRef.current = timestamp;
      const commands = collectHeldInputCommands(timestamp);

      if (deltaMs > 0) {
        commands.push({ type: 'tick', deltaMs });
      }

      applyCommands(commands);
      frameHandle = requestFrame(frame);
    };

    frameHandle = requestFrame(frame);

    return () => {
      if (frameHandle !== null) {
        cancelFrame(frameHandle);
      }
    };
  }, [applyCommands, collectHeldInputCommands, game.status]);

  const renderedCells = useMemo(() => createRenderedCells(game), [game]);
  const nextQueue = game.queue.length > 0 ? game.queue.slice(0, 5) : EMPTY_PREVIEW_QUEUE;

  return (
    <main className="app-shell" data-testid="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Keyboard arcade</p>
          <h1>TETRIS</h1>
        </div>
        <div className="status-strip" aria-label="Runtime status">
          <span data-testid="game-state">State: {formatStatus(game.status)}</span>
          <span data-testid="storage-status">Storage: {storageStatus}</span>
          <span data-testid="audio-status">Audio: {audioStatus}</span>
        </div>
      </header>

      <section className="game-layout" aria-label="Tetris app shell">
        <aside className="side-stack side-stack--left" aria-label="Stats and hold">
          <Metric testId="score" label="Score" value={game.score} />
          <Metric testId="high-score" label="Best" value={highScore?.score ?? 0} />
          <Metric testId="level" label="Level" value={game.level} />
          <Metric testId="lines" label="Lines" value={game.lines} />
          <section className="mini-panel" data-testid="hold-piece" aria-label="Held piece">
            <div className="section-heading">
              <span>Hold</span>
              <small>{game.holdAvailable ? 'Ready' : 'Locked'}</small>
            </div>
            <MiniPiece type={game.hold} emptyLabel="Empty" />
          </section>
        </aside>

        <section className="board-wrap" aria-label="Game board">
          <div
            className="game-board"
            data-testid="game-board"
            role="grid"
            aria-label="10 by 20 board"
          >
            {renderedCells.map((cell, index) => {
              const x = index % BOARD_WIDTH;
              const y = Math.floor(index / BOARD_WIDTH);
              const piece = cell.type ?? cell.ghost ?? '';
              const spokenPiece = piece || 'empty';

              return (
                <div
                  aria-label={`Board cell ${x},${y} ${cell.kind} ${spokenPiece}`}
                  className={cellClassName(cell)}
                  data-cell-index={index}
                  data-cell-kind={cell.kind}
                  data-piece={piece}
                  data-testid="board-cell"
                  data-x={x}
                  data-y={y}
                  key={index}
                  role="gridcell"
                >
                  <span className="cell-letter">{piece}</span>
                </div>
              );
            })}
          </div>
          {game.status !== 'playing' ? <BoardOverlay game={game} /> : null}
        </section>

        <aside className="side-stack side-stack--right" aria-label="Next queue and leaderboard">
          <section className="mini-panel" data-testid="next-queue" aria-label="Next queue">
            <div className="section-heading">
              <span>Next</span>
              <small>{nextQueue.length} queued</small>
            </div>
            <div className="next-stack">
              {nextQueue.slice(0, 3).map((piece, index) => (
                <MiniPiece key={`${piece}-${index}`} type={piece} />
              ))}
            </div>
          </section>

          <section className="controls" aria-label="Keyboard controls">
            <div className="section-heading">
              <span>Controls</span>
              <button
                aria-label={audioStatus === 'muted' ? 'Unmute audio' : 'Mute audio'}
                aria-pressed={audioStatus === 'muted'}
                className="icon-button audio-toggle"
                data-testid="audio-toggle"
                onClick={toggleMute}
                type="button"
              >
                {audioStatus === 'muted' ? (
                  <VolumeX aria-hidden="true" />
                ) : (
                  <Volume2 aria-hidden="true" />
                )}
                <span>{audioStatus === 'muted' ? 'Unmute' : 'Mute'}</span>
              </button>
            </div>
            <div className="control-grid">
              <kbd>A</kbd>
              <kbd>D</kbd>
              <kbd>S</kbd>
              <kbd>W</kbd>
              <kbd>Space</kbd>
              <kbd>H</kbd>
              <kbd>P</kbd>
              <kbd>M</kbd>
              <kbd>R</kbd>
            </div>
          </section>

          <section className="leaderboard" data-testid="leaderboard" aria-label="Local leaderboard">
            <div className="section-heading">
              <span>Leaderboard</span>
              <div className="section-heading__actions">
                <small>Local top 10</small>
                <button
                  aria-label="Reset leaderboard"
                  className="icon-button leaderboard-reset"
                  data-testid="leaderboard-reset"
                  disabled={leaderboard.length === 0 && highScore === null}
                  onClick={clearLeaderboard}
                  type="button"
                >
                  <Trash2 aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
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

interface MetricProps {
  readonly testId: string;
  readonly label: string;
  readonly value: number;
}

function Metric({ testId, label, value }: MetricProps) {
  return (
    <div className="metric" data-testid={testId}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

interface MiniPieceProps {
  readonly type: TetrominoType | null;
  readonly emptyLabel?: string;
}

function MiniPiece({ type, emptyLabel = '' }: MiniPieceProps) {
  if (type === null) {
    return (
      <div className="mini-piece mini-piece--empty" aria-label={emptyLabel || 'Empty piece'}>
        {emptyLabel}
      </div>
    );
  }

  const occupiedCells = createMiniPieceCells(type);

  return (
    <div className="mini-piece" aria-label={`${type} piece`}>
      {Array.from({ length: 16 }, (_, index) => {
        const filled = occupiedCells.has(index);
        return (
          <span
            className={
              filled ? `mini-cell mini-cell--filled piece-${type.toLowerCase()}` : 'mini-cell'
            }
            key={index}
          >
            {filled ? type : ''}
          </span>
        );
      })}
    </div>
  );
}

function createMiniPieceCells(type: TetrominoType): Set<number> {
  const definition = getTetromino(type);
  const offset =
    type === 'O' ? { x: 1, y: 1 } : definition.size === 3 ? { x: 0, y: 1 } : { x: 0, y: 0 };

  return new Set(definition.cells['0'].map((cell) => (cell.y + offset.y) * 4 + cell.x + offset.x));
}

interface BoardOverlayProps {
  readonly game: GameState;
}

function BoardOverlay({ game }: BoardOverlayProps) {
  const detail =
    game.status === 'game over'
      ? `Final score ${game.finalResult?.score ?? game.score}`
      : game.status === 'paused'
        ? 'P to resume'
        : 'R to start';

  return (
    <div className="board-overlay" aria-live="polite">
      <strong>{statusTitle(game.status)}</strong>
      <span>{detail}</span>
    </div>
  );
}
