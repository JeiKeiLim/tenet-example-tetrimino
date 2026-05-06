import { describe, expect, test } from 'vitest';

import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  TETROMINO_TYPES,
  canPlacePiece,
  clearFullLines,
  createBoardWithCells,
  createEmptyBoard,
  createGame,
  createReadyGame,
  createSevenBagRandomizer,
  drawFromSevenBag,
  drawPieces,
  getGravityIntervalMs,
  getHardDropScore,
  getKickTests,
  getLevelForLines,
  getLineClearScore,
  getPieceCells,
  getSoftDropScore,
  hardDrop,
  holdPiece,
  isBoardSized,
  lockActivePiece,
  LOCK_DELAY_MS,
  mergePiece,
  moveActive,
  projectGhostPiece,
  reduceGame,
  rotateActive,
  rotatePieceWithKicks,
  softDrop,
  tickGame,
  translatePiece,
  type ActivePiece,
  type Board,
  type GameState,
  type TetrominoType,
} from '.';

describe('Tetris engine', () => {
  test('creates and preserves a 10x20 visible board when pieces lock and lines clear', () => {
    const board = createEmptyBoard();
    const piece: ActivePiece = {
      type: 'O',
      rotation: '0',
      position: { x: 4, y: 18 },
    };

    const lockedBoard = mergePiece(board, piece);
    const fullBottomRow = createBoardWithCells(
      Array.from({ length: BOARD_WIDTH }, (_, x) => ({
        x,
        y: BOARD_HEIGHT - 1,
        type: 'T' as const,
      })),
    );
    const clearResult = clearFullLines(fullBottomRow);

    expect(isBoardSized(board)).toBe(true);
    expect(board).toHaveLength(20);
    expect(board[0]).toHaveLength(10);
    expect(lockedBoard[18]?.[4]).toBe('O');
    expect(lockedBoard[19]?.[5]).toBe('O');
    expect(clearResult.linesCleared).toBe(1);
    expect(isBoardSized(clearResult.board)).toBe(true);
    expect(clearResult.board[19]?.every((cell) => cell === null)).toBe(true);
  });

  test('draws each tetromino exactly once per 7-bag', () => {
    let randomizer = createSevenBagRandomizer('bag-seed');
    const drawnPieces: TetrominoType[] = [];

    for (let drawIndex = 0; drawIndex < 14; drawIndex += 1) {
      const draw = drawFromSevenBag(randomizer);
      drawnPieces.push(draw.piece);
      randomizer = draw.randomizer;
    }

    expectBag(drawnPieces.slice(0, 7));
    expectBag(drawnPieces.slice(7, 14));
  });

  test('projects the ghost piece to the hard-drop landing row', () => {
    const state = createGame({ pieceSequence: ['T'] });

    expect(state.active).not.toBeNull();
    expect(state.ghost).not.toBeNull();
    expect(state.ghost!.position.y).toBeGreaterThan(state.active!.position.y);
    expect(canPlacePiece(state.board, state.ghost!)).toBe(true);
    expect(canPlacePiece(state.board, translatePiece(state.ghost!, { x: 0, y: 1 }))).toBe(false);
  });

  test('allows hold once per spawned piece and restores hold after the next lock', () => {
    const state = createGame({ pieceSequence: ['T', 'I', 'O', 'J', 'L', 'S', 'Z'] });

    const afterFirstHold = holdPiece(state);
    const deniedSecondHold = holdPiece(afterFirstHold);
    const afterLock = hardDrop(deniedSecondHold);
    const afterSecondPieceHold = holdPiece(afterLock);

    expect(state.active?.type).toBe('T');
    expect(afterFirstHold.hold).toBe('T');
    expect(afterFirstHold.active?.type).toBe('I');
    expect(afterFirstHold.holdAvailable).toBe(false);
    expect(deniedSecondHold.active?.type).toBe('I');
    expect(deniedSecondHold.hold).toBe('T');
    expect(afterLock.active?.type).toBe('O');
    expect(afterLock.holdAvailable).toBe(true);
    expect(afterSecondPieceHold.active?.type).toBe('T');
    expect(afterSecondPieceHold.hold).toBe('O');
    expect(afterSecondPieceHold.holdAvailable).toBe(false);
  });

  test('scores hard drops, soft drops, and line clears with the configured values', () => {
    expect(getSoftDropScore(3)).toBe(3);
    expect(getHardDropScore(3)).toBe(6);
    expect([1, 2, 3, 4].map((lines) => getLineClearScore(lines, 2))).toEqual([
      200, 600, 1000, 1600,
    ]);

    const result = hardDrop(
      withActivePiece(createGame({ pieceSequence: ['I', 'O'] }), {
        board: boardWithNearlyFullRows([19], [3, 4, 5, 6]),
        active: {
          type: 'I',
          rotation: '0',
          position: { x: 3, y: 18 },
        },
      }),
    );

    expect(result.score).toBe(100);
    expect(result.lines).toBe(1);
    expect(result.level).toBe(1);
    expect(result.board[19]?.every((cell) => cell === null)).toBe(true);
  });

  test('increments level every 10 cleared lines and uses the current level for clear scoring', () => {
    const result = hardDrop(
      withActivePiece(
        {
          ...createGame({ pieceSequence: ['I', 'O'] }),
          lines: 8,
          level: 1,
        },
        {
          board: boardWithNearlyFullRows([16, 17, 18, 19], [4]),
          active: {
            type: 'I',
            rotation: 'R',
            position: { x: 2, y: 16 },
          },
        },
      ),
    );

    expect(getLevelForLines(9)).toBe(1);
    expect(getLevelForLines(10)).toBe(2);
    expect(result.score).toBe(800);
    expect(result.lines).toBe(12);
    expect(result.level).toBe(2);
    expect(result.events).toEqual(expect.arrayContaining(['tetris', 'levelUp']));
  });

  test('moves by gravity interval and locks only after the 500ms lock delay', () => {
    const state = createGame({ pieceSequence: ['O', 'T'] });
    const interval = getGravityIntervalMs(state.level);
    const beforeGravity = tickGame(state, interval - 1);
    const afterGravity = tickGame(beforeGravity, 1);
    const landed = withActivePiece(state, {
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 18 },
      },
    });
    const beforeLock = tickGame(landed, 499);
    const afterLock = tickGame(beforeLock, 1);

    expect(beforeGravity.active?.position.y).toBe(state.active?.position.y);
    expect(afterGravity.active?.position.y).toBe((state.active?.position.y ?? 0) + 1);
    expect(beforeLock.active?.type).toBe('O');
    expect(beforeLock.status).toBe('playing');
    expect(afterLock.board[18]?.[4]).toBe('O');
    expect(afterLock.board[19]?.[5]).toBe('O');
    expect(afterLock.active?.type).toBe('T');
    expect(afterLock.events).toContain('lock');
  });

  test('sets game over when the spawn position is blocked', () => {
    const blockedSpawnBoard = createBoardWithCells([{ x: 4, y: 0, type: 'Z' }]);
    const state = createGame({ board: blockedSpawnBoard, pieceSequence: ['T'] });

    expect(state.status).toBe('game over');
    expect(state.active).toBeNull();
    expect(state.finalResult).toEqual({ score: 0, lines: 0, level: 1 });
    expect(state.events).toContain('gameOver');
  });

  test('uses JLSTZ and I SRS-style wall kicks at the left wall', () => {
    const board = createEmptyBoard();
    const jPiece: ActivePiece = {
      type: 'J',
      rotation: 'R',
      position: { x: -1, y: 0 },
    };
    const iPiece: ActivePiece = {
      type: 'I',
      rotation: 'R',
      position: { x: -2, y: 0 },
    };

    const rotatedJ = rotatePieceWithKicks(board, jPiece, 'counterclockwise');
    const rotatedI = rotatePieceWithKicks(board, iPiece, 'counterclockwise');

    expect(canPlacePiece(board, jPiece)).toBe(true);
    expect(rotatedJ).toMatchObject({ rotation: '0', position: { x: 0, y: 0 } });
    expect(getPieceCells(rotatedJ!).every((cell) => cell.x >= 0)).toBe(true);
    expect(canPlacePiece(board, iPiece)).toBe(true);
    expect(rotatedI).toMatchObject({ rotation: '0', position: { x: 0, y: 0 } });
    expect(getPieceCells(rotatedI!).every((cell) => cell.x >= 0)).toBe(true);
  });

  test('keeps gameplay controls inert while paused through the reducer API', () => {
    const playing = createGame({ pieceSequence: ['O', 'T'] });
    const paused = reduceGame(playing, { type: 'pause' });
    const ignoredDrop = reduceGame(paused, { type: 'hardDrop' });
    const resumed = reduceGame(ignoredDrop, { type: 'resume' });
    const afterDrop = reduceGame(resumed, { type: 'hardDrop' });

    expect(paused.status).toBe('paused');
    expect(ignoredDrop.score).toBe(playing.score);
    expect(ignoredDrop.active).toEqual(playing.active);
    expect(resumed.status).toBe('playing');
    expect(afterDrop.score).toBeGreaterThan(playing.score);
  });

  test('starts and restarts through the reducer API with deterministic next pieces', () => {
    const ready = createReadyGame({ pieceSequence: ['T', 'O'] });
    const started = reduceGame(ready, { type: 'start' });
    const ignoredStart = reduceGame(started, { type: 'start' });
    const restarted = reduceGame(started, {
      type: 'restart',
      options: { pieceSequence: ['O', 'I'] },
    });

    expect(ready.status).toBe('ready');
    expect(started.status).toBe('playing');
    expect(started.active?.type).toBe('T');
    expect(ignoredStart.active).toEqual(started.active);
    expect(ignoredStart.events).toEqual([]);
    expect(restarted.active?.type).toBe('O');
    expect(restarted.score).toBe(0);
  });

  test('moves, rotates, and soft drops active pieces while updating visible state', () => {
    const state = createGame({ pieceSequence: ['T'] });
    const movedLeft = reduceGame(state, { type: 'moveLeft' });
    const movedRight = reduceGame(movedLeft, { type: 'moveRight' });
    const rotated = reduceGame(movedRight, { type: 'rotateClockwise' });
    const softDropped = reduceGame(rotated, { type: 'softDrop' });

    expect(movedLeft.active?.position.x).toBe((state.active?.position.x ?? 0) - 1);
    expect(movedLeft.events).toEqual(['move']);
    expect(movedRight.active?.position.x).toBe(state.active?.position.x);
    expect(rotated.active?.rotation).toBe('R');
    expect(rotated.events).toEqual(['rotate']);
    expect(softDropped.score).toBe(1);
    expect(softDropped.active?.position.y).toBe((rotated.active?.position.y ?? 0) + 1);
    expect(softDropped.events).toEqual(['softDrop']);
  });

  test('rejects blocked move, rotation, and soft drop commands without changing score', () => {
    const blockedMoveState = withActivePiece(createGame({ pieceSequence: ['I'] }), {
      active: {
        type: 'I',
        rotation: '0',
        position: { x: 0, y: 0 },
      },
    });
    const blockedSoftDropState = withActivePiece(createGame({ pieceSequence: ['O'] }), {
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 18 },
      },
    });
    const blockedRotationState = withActivePiece(createGame({ pieceSequence: ['T'] }), {
      board: fullBoard(),
      active: {
        type: 'T',
        rotation: '0',
        position: { x: 3, y: 0 },
      },
    });

    const blockedMove = moveActive(blockedMoveState, -1);
    const blockedSoftDrop = softDrop(blockedSoftDropState);
    const blockedRotation = rotateActive(blockedRotationState, 'clockwise');

    expect(blockedMove.active).toEqual(blockedMoveState.active);
    expect(blockedMove.events).toEqual([]);
    expect(blockedSoftDrop.score).toBe(blockedSoftDropState.score);
    expect(blockedSoftDrop.lockElapsedMs).toBe(0);
    expect(blockedRotation.active).toEqual(blockedRotationState.active);
    expect(blockedRotation.events).toEqual([]);
  });

  test('ends the game when swapping a held piece into a blocked spawn', () => {
    const state = withActivePiece(createGame({ pieceSequence: ['O'] }), {
      board: createBoardWithCells([{ x: 4, y: 0, type: 'Z' }]),
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 4 },
      },
    });
    const result = holdPiece({
      ...state,
      hold: 'T',
      holdAvailable: true,
    });

    expect(result.status).toBe('game over');
    expect(result.events).toEqual(['hold', 'gameOver']);
    expect(result.finalResult).toEqual({ score: 0, lines: 0, level: 1 });
  });

  test('handles no-op ticks without changing the active piece', () => {
    const state = createGame({ pieceSequence: ['O', 'T'] });
    const noOp = tickGame(state, 0);

    expect(noOp.active).toEqual(state.active);
    expect(noOp.events).toEqual([]);
  });

  test('applies leftover gravity time to lock delay when landing mid-tick', () => {
    const state = createGame({ pieceSequence: ['O', 'T'] });
    const interval = getGravityIntervalMs(state.level);
    const nearFloor = withActivePiece(state, {
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 17 },
      },
    });
    const waitingOnLock = tickGame(nearFloor, interval + LOCK_DELAY_MS - 1);
    const locked = tickGame(nearFloor, interval * 3);

    expect(waitingOnLock.active).toMatchObject({
      type: 'O',
      position: { x: 4, y: 18 },
    });
    expect(waitingOnLock.board[18]?.[4]).toBeNull();
    expect(waitingOnLock.lockElapsedMs).toBe(LOCK_DELAY_MS - 1);
    expect(waitingOnLock.status).toBe('playing');
    expect(locked.board[18]?.[4]).toBe('O');
    expect(locked.board[19]?.[5]).toBe('O');
    expect(locked.active?.type).toBe('T');
    expect(locked.active?.position.y).toBe(1);
    expect(locked.gravityElapsedMs).toBe(interval * 3 - interval - LOCK_DELAY_MS - interval);
    expect(locked.events).toContain('lock');
  });

  test('preserves post-lock remainder so one large tick matches sliced ticks', () => {
    const state = createGame({ pieceSequence: ['O', 'T', 'I'] });
    const interval = getGravityIntervalMs(state.level);
    const nearFloor = withActivePiece(state, {
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 17 },
      },
    });

    const largeTick = tickGame(nearFloor, 2400);
    const slicedTicks = tickBySlices(nearFloor, [interval, LOCK_DELAY_MS, 1100]);

    expect(stateWithoutEvents(largeTick)).toEqual(stateWithoutEvents(slicedTicks));
    expect(largeTick.board[18]?.[4]).toBe('O');
    expect(largeTick.board[19]?.[5]).toBe('O');
    expect(largeTick.active).toMatchObject({
      type: 'T',
      position: { x: 3, y: 1 },
    });
    expect(largeTick.gravityElapsedMs).toBe(300);
    expect(largeTick.lockElapsedMs).toBeNull();
    expect(largeTick.events).toContain('lock');
  });

  test('uses post-clear level timing when leftover time advances the spawned piece', () => {
    const state = {
      ...createGame({ pieceSequence: ['O', 'T', 'I'] }),
      lines: 9,
      level: 1,
    };
    const interval = getGravityIntervalMs(state.level);
    const nextLevelInterval = getGravityIntervalMs(2);
    const nearFloor = withActivePiece(state, {
      board: boardWithNearlyFullRows([19], [4, 5]),
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 17 },
      },
    });

    const largeTick = tickGame(nearFloor, 2400);
    const slicedTicks = tickBySlices(nearFloor, [interval, LOCK_DELAY_MS, 1100]);

    expect(stateWithoutEvents(largeTick)).toEqual(stateWithoutEvents(slicedTicks));
    expect(largeTick.lines).toBe(10);
    expect(largeTick.level).toBe(2);
    expect(largeTick.score).toBe(100);
    expect(largeTick.board[19]?.[4]).toBe('O');
    expect(largeTick.board[19]?.[5]).toBe('O');
    expect(largeTick.active).toMatchObject({
      type: 'T',
      position: { x: 3, y: 1 },
    });
    expect(largeTick.gravityElapsedMs).toBe(1100 - nextLevelInterval);
    expect(largeTick.events).toEqual(expect.arrayContaining(['lock', 'lineClear', 'levelUp']));
  });

  test('stops consuming post-lock remainder after blocked spawn ends the game', () => {
    const state = createGame({ pieceSequence: ['O', 'T', 'I'] });
    const interval = getGravityIntervalMs(state.level);
    const nearFloor = withActivePiece(state, {
      board: createBoardWithCells([{ x: 4, y: 0, type: 'Z' }]),
      active: {
        type: 'O',
        rotation: '0',
        position: { x: 4, y: 17 },
      },
    });

    const largeTick = tickGame(nearFloor, 2400);
    const slicedTicks = tickBySlices(nearFloor, [interval, LOCK_DELAY_MS, 1100]);

    expect(stateWithoutEvents(largeTick)).toEqual(stateWithoutEvents(slicedTicks));
    expect(largeTick.status).toBe('game over');
    expect(largeTick.active).toBeNull();
    expect(largeTick.board[18]?.[4]).toBe('O');
    expect(largeTick.board[19]?.[5]).toBe('O');
    expect(largeTick.finalResult).toEqual({ score: 0, lines: 0, level: 1 });
    expect(largeTick.events).toEqual(expect.arrayContaining(['lock', 'gameOver']));
  });

  test('keeps lock calls with no active piece as an event-only state update', () => {
    const state = createGame({ pieceSequence: ['O'] });
    const result = lockActivePiece({ ...state, active: null, ghost: null }, ['hardDrop']);

    expect(result.status).toBe('playing');
    expect(result.active).toBeNull();
    expect(result.events).toEqual(['hardDrop']);
  });

  test('supports batch draws, numeric seeds, O-piece kicks, and scoring edge values', () => {
    const drawResult = drawPieces(createSevenBagRandomizer(123), 7);

    expectBag(drawResult.pieces);
    expect(drawPieces(drawResult.randomizer, 0).pieces).toEqual([]);
    expect(getKickTests('O', '0', 'R')).toEqual([{ x: 0, y: 0 }]);
    expect(getKickTests('T', 'R', 'R')).toEqual([{ x: 0, y: 0 }]);
    expect(getLineClearScore(5, 1)).toBe(0);
    expect(getGravityIntervalMs(0)).toBe(800);
    expect(getGravityIntervalMs(100)).toBe(80);
  });
});

function expectBag(pieces: readonly TetrominoType[]) {
  expect([...pieces].sort()).toEqual([...TETROMINO_TYPES].sort());
}

function boardWithNearlyFullRows(rows: readonly number[], gapColumns: readonly number[]): Board {
  return createBoardWithCells(
    rows.flatMap((y) =>
      Array.from({ length: BOARD_WIDTH }, (_, x) => ({ x, y, type: 'J' as const })).filter(
        (cell) => !gapColumns.includes(cell.x),
      ),
    ),
  );
}

function fullBoard(type: TetrominoType = 'Z'): Board {
  return createBoardWithCells(
    Array.from({ length: BOARD_HEIGHT }, (_, y) =>
      Array.from({ length: BOARD_WIDTH }, (_, x) => ({ x, y, type })),
    ).flat(),
  );
}

function tickBySlices(state: GameState, slices: readonly number[]): GameState {
  return slices.reduce((nextState, deltaMs) => tickGame(nextState, deltaMs), state);
}

function stateWithoutEvents(state: GameState): Omit<GameState, 'events'> {
  return {
    board: state.board,
    active: state.active,
    ghost: state.ghost,
    hold: state.hold,
    holdAvailable: state.holdAvailable,
    queue: state.queue,
    randomizer: state.randomizer,
    score: state.score,
    lines: state.lines,
    level: state.level,
    gravityElapsedMs: state.gravityElapsedMs,
    lockElapsedMs: state.lockElapsedMs,
    status: state.status,
    finalResult: state.finalResult,
    nextQueueSize: state.nextQueueSize,
  };
}

function withActivePiece(
  state: GameState,
  overrides: {
    readonly board?: Board;
    readonly active: ActivePiece;
  },
): GameState {
  const board = overrides.board ?? state.board;

  return {
    ...state,
    board,
    active: overrides.active,
    ghost: projectGhostPiece(board, overrides.active),
    status: 'playing',
    lockElapsedMs: null,
  };
}
