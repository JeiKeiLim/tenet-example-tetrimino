import {
  canPlacePiece,
  clearFullLines,
  cloneBoard,
  createEmptyBoard,
  isPieceLanded,
  mergePiece,
  translatePiece,
} from './board';
import { DEFAULT_NEXT_QUEUE_SIZE, LOCK_DELAY_MS } from './constants';
import { createSevenBagRandomizer, drawFromSevenBag, type SevenBagRandomizer } from './randomizer';
import {
  getGravityIntervalMs,
  getHardDropScore,
  getLevelForLines,
  getLineClearScore,
  getSoftDropScore,
} from './scoring';
import { createSpawnPiece } from './tetrominoes';
import { rotatePieceWithKicks, type RotationDirection } from './rotation';
import type {
  ActivePiece,
  Board,
  EngineEventName,
  EngineStatus,
  FinishedGame,
  TetrominoType,
} from './types';

export interface GameOptions {
  readonly seed?: string | number;
  readonly board?: Board;
  readonly pieceSequence?: readonly TetrominoType[];
  readonly nextQueueSize?: number;
}

export interface GameState {
  readonly board: Board;
  readonly active: ActivePiece | null;
  readonly ghost: ActivePiece | null;
  readonly hold: TetrominoType | null;
  readonly holdAvailable: boolean;
  readonly queue: readonly TetrominoType[];
  readonly randomizer: SevenBagRandomizer;
  readonly score: number;
  readonly lines: number;
  readonly level: number;
  readonly gravityElapsedMs: number;
  readonly lockElapsedMs: number | null;
  readonly status: EngineStatus;
  readonly events: readonly EngineEventName[];
  readonly finalResult: FinishedGame | null;
  readonly nextQueueSize: number;
}

export type GameCommand =
  | { readonly type: 'start' }
  | { readonly type: 'restart'; readonly options?: GameOptions }
  | { readonly type: 'tick'; readonly deltaMs: number }
  | { readonly type: 'moveLeft' }
  | { readonly type: 'moveRight' }
  | { readonly type: 'rotateClockwise' }
  | { readonly type: 'rotateCounterclockwise' }
  | { readonly type: 'softDrop' }
  | { readonly type: 'hardDrop' }
  | { readonly type: 'hold' }
  | { readonly type: 'pause' }
  | { readonly type: 'resume' };

export function createReadyGame(options: GameOptions = {}): GameState {
  return createBaseState(options, 'ready');
}

export function createGame(options: GameOptions = {}): GameState {
  return spawnNextPiece(createBaseState(options, 'playing'), []);
}

export function reduceGame(state: GameState, command: GameCommand): GameState {
  switch (command.type) {
    case 'start':
      return state.status === 'ready'
        ? spawnNextPiece({ ...withEvents(state, []), status: 'playing' }, [])
        : withEvents(state, []);
    case 'restart':
      return createGame(command.options);
    case 'tick':
      return tickGame(state, command.deltaMs);
    case 'moveLeft':
      return moveActive(state, -1);
    case 'moveRight':
      return moveActive(state, 1);
    case 'rotateClockwise':
      return rotateActive(state, 'clockwise');
    case 'rotateCounterclockwise':
      return rotateActive(state, 'counterclockwise');
    case 'softDrop':
      return softDrop(state);
    case 'hardDrop':
      return hardDrop(state);
    case 'hold':
      return holdPiece(state);
    case 'pause':
      return pauseGame(state);
    case 'resume':
      return resumeGame(state);
    default:
      return state;
  }
}

export function projectGhostPiece(board: Board, piece: ActivePiece): ActivePiece {
  let ghost = piece;

  while (canPlacePiece(board, translatePiece(ghost, { x: 0, y: 1 }))) {
    ghost = translatePiece(ghost, { x: 0, y: 1 });
  }

  return ghost;
}

export function moveActive(state: GameState, offsetX: -1 | 1): GameState {
  if (state.status !== 'playing' || state.active === null) {
    return withEvents(state, []);
  }

  const candidate = translatePiece(state.active, { x: offsetX, y: 0 });

  if (!canPlacePiece(state.board, candidate)) {
    return withEvents(state, []);
  }

  return updateActivePiece(state, candidate, ['move']);
}

export function rotateActive(state: GameState, direction: RotationDirection): GameState {
  if (state.status !== 'playing' || state.active === null) {
    return withEvents(state, []);
  }

  const candidate = rotatePieceWithKicks(state.board, state.active, direction);

  return candidate === null
    ? withEvents(state, [])
    : updateActivePiece(state, candidate, ['rotate']);
}

export function softDrop(state: GameState): GameState {
  if (state.status !== 'playing' || state.active === null) {
    return withEvents(state, []);
  }

  const candidate = translatePiece(state.active, { x: 0, y: 1 });

  if (!canPlacePiece(state.board, candidate)) {
    return withEvents(
      {
        ...state,
        lockElapsedMs: state.lockElapsedMs ?? 0,
      },
      [],
    );
  }

  return updateActivePiece(
    {
      ...state,
      score: state.score + getSoftDropScore(1),
    },
    candidate,
    ['softDrop'],
  );
}

export function hardDrop(state: GameState): GameState {
  if (state.status !== 'playing' || state.active === null) {
    return withEvents(state, []);
  }

  const ghost = projectGhostPiece(state.board, state.active);
  const droppedCells = ghost.position.y - state.active.position.y;

  return lockActivePiece(
    {
      ...state,
      active: ghost,
      ghost,
      score: state.score + getHardDropScore(droppedCells),
      events: ['hardDrop'],
    },
    ['hardDrop'],
  );
}

export function holdPiece(state: GameState): GameState {
  if (state.status !== 'playing' || state.active === null || !state.holdAvailable) {
    return withEvents(state, []);
  }

  const currentType = state.active.type;

  if (state.hold === null) {
    const spawned = spawnNextPiece(
      {
        ...state,
        active: null,
        ghost: null,
        hold: currentType,
        holdAvailable: false,
        gravityElapsedMs: 0,
        lockElapsedMs: null,
      },
      ['hold'],
    );

    return spawned.status === 'playing'
      ? {
          ...spawned,
          holdAvailable: false,
          events: ['hold'],
        }
      : spawned;
  }

  const swappedPiece = createSpawnPiece(state.hold);
  const nextState: GameState = {
    ...state,
    active: swappedPiece,
    hold: currentType,
    holdAvailable: false,
    gravityElapsedMs: 0,
    lockElapsedMs: null,
    events: ['hold'],
  };

  if (!canPlacePiece(nextState.board, swappedPiece)) {
    return finishGame(
      {
        ...nextState,
        active: null,
        ghost: null,
      },
      ['hold', 'gameOver'],
    );
  }

  return withGhost(nextState);
}

export function tickGame(state: GameState, deltaMs: number): GameState {
  if (state.status !== 'playing' || state.active === null || deltaMs <= 0) {
    return withEvents(state, []);
  }

  return advancePlayingTime(withEvents(state, []), deltaMs);
}

export function pauseGame(state: GameState): GameState {
  return state.status === 'playing'
    ? {
        ...state,
        status: 'paused',
        events: ['pause'],
      }
    : withEvents(state, []);
}

export function resumeGame(state: GameState): GameState {
  return state.status === 'paused'
    ? {
        ...state,
        status: 'playing',
        events: ['resume'],
      }
    : withEvents(state, []);
}

export function lockActivePiece(
  state: GameState,
  leadingEvents: readonly EngineEventName[] = [],
): GameState {
  if (state.active === null) {
    return withEvents(state, [...leadingEvents]);
  }

  const lockedBoard = mergePiece(state.board, state.active);
  const clearResult = clearFullLines(lockedBoard);
  const nextLines = state.lines + clearResult.linesCleared;
  const nextLevel = getLevelForLines(nextLines);
  const lineScore = getLineClearScore(clearResult.linesCleared, state.level);
  const events: EngineEventName[] = [...leadingEvents, 'lock'];

  if (clearResult.linesCleared === 4) {
    events.push('tetris');
  } else if (clearResult.linesCleared > 0) {
    events.push('lineClear');
  }

  if (nextLevel > state.level) {
    events.push('levelUp');
  }

  return spawnNextPiece(
    {
      ...state,
      board: clearResult.board,
      active: null,
      ghost: null,
      score: state.score + lineScore,
      lines: nextLines,
      level: nextLevel,
      gravityElapsedMs: 0,
      lockElapsedMs: null,
      events,
    },
    events,
  );
}

function createBaseState(options: GameOptions, status: EngineStatus): GameState {
  const randomizer = createSevenBagRandomizer(options.seed, options.pieceSequence);

  return {
    board: options.board === undefined ? createEmptyBoard() : cloneBoard(options.board),
    active: null,
    ghost: null,
    hold: null,
    holdAvailable: false,
    queue: [],
    randomizer,
    score: 0,
    lines: 0,
    level: 1,
    gravityElapsedMs: 0,
    lockElapsedMs: null,
    status,
    events: [],
    finalResult: null,
    nextQueueSize: options.nextQueueSize ?? DEFAULT_NEXT_QUEUE_SIZE,
  };
}

function spawnNextPiece(
  state: GameState,
  leadingEvents: readonly EngineEventName[] = state.events,
): GameState {
  if (state.status !== 'playing') {
    return withEvents(state, [...leadingEvents]);
  }

  const queueDraw = ensureQueue(state.queue, state.randomizer, 1);
  const [type, ...remainingQueue] = queueDraw.queue;
  const nextQueueDraw = ensureQueue(remainingQueue, queueDraw.randomizer, state.nextQueueSize);
  const active = createSpawnPiece(type);
  const nextState: GameState = {
    ...state,
    active,
    holdAvailable: true,
    queue: nextQueueDraw.queue,
    randomizer: nextQueueDraw.randomizer,
    gravityElapsedMs: 0,
    lockElapsedMs: null,
    events: [...leadingEvents],
  };

  if (!canPlacePiece(nextState.board, active)) {
    return finishGame(
      {
        ...nextState,
        active: null,
        ghost: null,
        holdAvailable: false,
      },
      [...leadingEvents, 'gameOver'],
    );
  }

  return withGhost(nextState);
}

function ensureQueue(
  queue: readonly TetrominoType[],
  randomizer: SevenBagRandomizer,
  size: number,
): { readonly queue: TetrominoType[]; readonly randomizer: SevenBagRandomizer } {
  const nextQueue = [...queue];
  let nextRandomizer = randomizer;

  while (nextQueue.length < size) {
    const draw = drawFromSevenBag(nextRandomizer);
    nextQueue.push(draw.piece);
    nextRandomizer = draw.randomizer;
  }

  return {
    queue: nextQueue,
    randomizer: nextRandomizer,
  };
}

function updateActivePiece(
  state: GameState,
  active: ActivePiece,
  events: readonly EngineEventName[],
): GameState {
  return withGhost({
    ...state,
    active,
    lockElapsedMs: isPieceLanded(state.board, active) ? 0 : null,
    events,
  });
}

function withGhost(state: GameState): GameState {
  return {
    ...state,
    ghost: state.active === null ? null : projectGhostPiece(state.board, state.active),
  };
}

function advancePlayingTime(state: GameState, deltaMs: number): GameState {
  let remainingMs = deltaMs;
  let nextState = state;
  let events: EngineEventName[] = [];

  while (remainingMs > 0 && nextState.status === 'playing' && nextState.active !== null) {
    const active = nextState.active;

    if (isPieceLanded(nextState.board, active)) {
      const lockElapsedMs = nextState.lockElapsedMs ?? 0;
      const lockRemainingMs = Math.max(0, LOCK_DELAY_MS - lockElapsedMs);

      if (remainingMs < lockRemainingMs) {
        return withGhost({
          ...nextState,
          gravityElapsedMs: 0,
          lockElapsedMs: lockElapsedMs + remainingMs,
          events,
        });
      }

      remainingMs -= lockRemainingMs;
      nextState = lockActivePiece(
        {
          ...nextState,
          active,
          gravityElapsedMs: 0,
          lockElapsedMs: LOCK_DELAY_MS,
          events,
        },
        events,
      );
      events = [...nextState.events];
      continue;
    }

    const interval = getGravityIntervalMs(nextState.level);
    const gravityRemainingMs = Math.max(0, interval - nextState.gravityElapsedMs);

    if (remainingMs < gravityRemainingMs) {
      return withGhost({
        ...nextState,
        gravityElapsedMs: nextState.gravityElapsedMs + remainingMs,
        lockElapsedMs: null,
        events,
      });
    }

    remainingMs -= gravityRemainingMs;

    const candidate = translatePiece(active, { x: 0, y: 1 });

    nextState = withGhost({
      ...nextState,
      active: candidate,
      gravityElapsedMs: 0,
      lockElapsedMs: isPieceLanded(nextState.board, candidate) ? 0 : null,
      events,
    });
  }

  return withEvents(nextState, events);
}

function finishGame(state: GameState, events: readonly EngineEventName[]): GameState {
  return {
    ...state,
    active: null,
    ghost: null,
    holdAvailable: false,
    status: 'game over',
    events,
    finalResult: {
      score: state.score,
      lines: state.lines,
      level: state.level,
    },
  };
}

function withEvents(state: GameState, events: readonly EngineEventName[]): GameState {
  return {
    ...state,
    events,
  };
}
