import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import App from './App';
import { HIGH_SCORE_KEY, LEADERBOARD_KEY } from './browser';
import { BOARD_HEIGHT, getGravityIntervalMs, LOCK_DELAY_MS } from './game';
import { readShellOptionsFromSearch } from './shellOptions';

let storageValues: Map<string, string>;
let frameCallbacks: Map<number, FrameRequestCallback>;
let nextFrameHandle: number;

interface BoardCellSnapshot {
  readonly x: number;
  readonly y: number;
  readonly kind: string;
  readonly piece: string;
  readonly className: string;
  readonly ariaLabel: string;
}

describe('App game UI', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    storageValues = new Map<string, string>();
    frameCallbacks = new Map<number, FrameRequestCallback>();
    nextFrameHandle = 1;

    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        clear: () => storageValues.clear(),
        getItem: (key: string) => storageValues.get(key) ?? null,
        removeItem: (key: string) => storageValues.delete(key),
        setItem: (key: string, value: string) => storageValues.set(key, value),
      },
    });
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: TestAudioContext,
    });
    Object.defineProperty(window, 'webkitAudioContext', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      value: (callback: FrameRequestCallback) => {
        const handle = nextFrameHandle;
        nextFrameHandle += 1;
        frameCallbacks.set(handle, callback);
        return handle;
      },
    });
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      value: (handle: number) => {
        frameCallbacks.delete(handle);
      },
    });
  });

  afterEach(() => {
    cleanup();
    frameCallbacks.clear();
    vi.restoreAllMocks();
  });

  test('renders the arcade layout with stable board, stats, hold, next queue, controls, and leaderboard regions', () => {
    render(<App />);

    expect(screen.getByTestId('app-shell').textContent).toContain('TETRIS');
    expect(screen.getByLabelText('Stats and hold')).not.toBeNull();
    expect(screen.getByLabelText('Game board')).not.toBeNull();
    expect(screen.getByLabelText('Next queue and leaderboard')).not.toBeNull();
    expect(screen.getByLabelText('Keyboard controls')).not.toBeNull();
    expect(screen.getAllByTestId('board-cell')).toHaveLength(200);
    expect(readBoardCell(0)).toMatchObject({ x: 0, y: 0, kind: 'empty', piece: '' });
    expect(readBoardCell(199)).toMatchObject({ x: 9, y: 19, kind: 'empty', piece: '' });
    expect(screen.getByTestId('game-state').textContent).toContain('ready');
    expect(screen.getByTestId('score').textContent).toContain('0');
    expect(screen.getByTestId('level').textContent).toContain('1');
    expect(screen.getByTestId('lines').textContent).toContain('0');
    expect(screen.getByTestId('hold-piece').textContent).toContain('Empty');
    expect(nextPieceLabels()).toHaveLength(3);
    expect(nextPieceLabels().length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('leaderboard').textContent).toContain('No scores yet');
  });

  test('starts a playable engine-backed board and exposes active and ghost cells after restart', () => {
    render(<App />);

    pressKey('KeyR');

    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(activeCells()).toHaveLength(4);
    expect(ghostCells()).toHaveLength(4);
    expect(screen.queryByText('R to start')).toBeNull();
    expect(frameCallbacks.size).toBeGreaterThan(0);
  });

  test('A, D, W, and S update visible board-cell coordinates, metadata, classes, aria labels, and soft-drop score', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    pressKey('KeyH');

    const startCells = activeCells();
    expect(activePieceType()).toBe('T');
    expectActiveCellMetadata(startCells);

    pressKey('KeyA');
    const leftCells = activeCells();
    expect(coordinates(leftCells)).toEqual(translateCoordinates(startCells, -1, 0));
    expectActiveCellMetadata(leftCells);

    pressKey('KeyD');
    const rightCells = activeCells();
    expect(coordinates(rightCells)).toEqual(coordinates(startCells));
    expectActiveCellMetadata(rightCells);

    pressKey('KeyW');
    const rotatedCells = activeCells();
    expect(coordinates(rotatedCells)).not.toEqual(coordinates(rightCells));
    expectActiveCellMetadata(rotatedCells);

    const beforeSoftDropScore = numericText(screen.getByTestId('score').textContent);
    pressKey('KeyS');
    const softDroppedCells = activeCells();
    expect(coordinates(softDroppedCells)).toEqual(translateCoordinates(rotatedCells, 0, 1));
    expect(numericText(screen.getByTestId('score').textContent)).toBe(beforeSoftDropScore + 1);
    expectActiveCellMetadata(softDroppedCells);
  });

  test('hold works once per active piece, ignores the second hold before lock, and re-enables after hard-drop lock', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    expect(activePieceType()).toBe('I');
    expect(holdPieceLabel()).toBe('Empty');

    pressKey('KeyH');
    expect(holdPieceLabel()).toBe('I piece');
    expect(screen.getByTestId('hold-piece').textContent).toContain('Locked');
    expect(activePieceType()).toBe('T');

    const afterFirstHold = serializeCells(activeCells());
    pressKey('KeyH');
    expect(serializeCells(activeCells())).toBe(afterFirstHold);
    expect(holdPieceLabel()).toBe('I piece');

    pressKey('Space');
    expect(holdPieceLabel()).toBe('I piece');
    expect(screen.getByTestId('hold-piece').textContent).toContain('Ready');
    expect(activePieceType()).toBe('O');

    pressKey('KeyH');
    expect(holdPieceLabel()).toBe('O piece');
    expect(screen.getByTestId('hold-piece').textContent).toContain('Locked');
    expect(activePieceType()).toBe('I');
  });

  test('ghost cells are distinct from active and locked cells and update landing position after movement', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');

    const initialActive = activeCells();
    const initialLocked = lockedCells();
    const initialGhost = ghostCells();
    expect(initialGhost).toHaveLength(4);
    expect(initialGhost.every((cell) => cell.className.includes('board-cell--ghost'))).toBe(true);
    expect(initialGhost.every((cell) => !cell.className.includes('board-cell--filled'))).toBe(true);
    expect(initialGhost.every((cell) => cell.ariaLabel.includes('ghost'))).toBe(true);
    expect(noCoordinateOverlap(initialGhost, initialActive)).toBe(true);
    expect(noCoordinateOverlap(initialGhost, initialLocked)).toBe(true);

    pressKey('KeyA');
    const movedGhost = ghostCells();
    expect(movedGhost).toHaveLength(4);
    expect(serializeCoordinates(movedGhost)).not.toBe(serializeCoordinates(initialGhost));
    expect(noCoordinateOverlap(movedGhost, activeCells())).toBe(true);
    expect(noCoordinateOverlap(movedGhost, lockedCells())).toBe(true);
  });

  test('RAF gravity advances the piece while playing, freezes while paused, and resumes after P', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    const startCells = activeCells();
    runFrames([0, 250, 500, 750, getGravityIntervalMs(1) + 250]);
    expect(coordinates(activeCells())).toEqual(translateCoordinates(startCells, 0, 1));

    pressKey('KeyP');
    const pausedCells = activeCells();
    runAllRegisteredFrames(getGravityIntervalMs(1) + LOCK_DELAY_MS + 2000);
    expect(serializeCells(activeCells())).toBe(serializeCells(pausedCells));

    pressKey('KeyP');
    runFrames([3000, 3250, 3500, 3750, 4000]);
    expect(coordinates(activeCells())).toEqual(translateCoordinates(pausedCells, 0, 1));
  });

  test('pause freezes movement, drop, hold, and gravity effects by cell metadata while P and M remain available', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    pressKey('KeyP');

    expect(screen.getByTestId('game-state').textContent).toContain('paused');
    expect(screen.getByText('Paused')).not.toBeNull();
    const pausedBoard = serializeVisibleBoard();
    const pausedScore = screen.getByTestId('score').textContent;
    const pausedHold = screen.getByTestId('hold-piece').textContent;

    pressKey('KeyA');
    pressKey('KeyD');
    pressKey('KeyW');
    pressKey('KeyS');
    pressKey('Space');
    pressKey('KeyH');
    runAllRegisteredFrames(getGravityIntervalMs(1) + LOCK_DELAY_MS + 3000);

    expect(serializeVisibleBoard()).toBe(pausedBoard);
    expect(screen.getByTestId('score').textContent).toBe(pausedScore);
    expect(screen.getByTestId('hold-piece').textContent).toBe(pausedHold);

    pressKey('KeyM');
    expect(screen.getByTestId('audio-status').textContent).toContain('muted');
    expect(screen.getByTestId('game-state').textContent).toContain('paused');
    expect(serializeVisibleBoard()).toBe(pausedBoard);

    pressKey('KeyP');
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
  });

  test('pause freezes landed-piece lock delay and only spends resumed unpaused time', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    const landedCells = softDropUntilActiveStops();
    expect(landedCells.some((cell) => cell.y === BOARD_HEIGHT - 1)).toBe(true);
    expect(ghostCells()).toHaveLength(0);

    const unpausedLockDelayBeforePauseMs = LOCK_DELAY_MS - 5;
    const remainingUnpausedLockDelayMs = LOCK_DELAY_MS - unpausedLockDelayBeforePauseMs;
    const lockDelayStartedAtMs = 10_000;

    runFrames([
      lockDelayStartedAtMs,
      lockDelayStartedAtMs + 250,
      lockDelayStartedAtMs + unpausedLockDelayBeforePauseMs,
    ]);

    const lockDelayActive = serializeCells(activeCells());
    const lockDelayLocked = serializeCells(lockedCells());
    const lockDelayBoard = serializeVisibleBoard();
    const lockDelayScore = screen.getByTestId('score').textContent;

    expect(lockDelayActive).toBe(serializeCells(landedCells));
    expect(screen.getByTestId('game-state').textContent).toContain('playing');

    const callbacksRegisteredBeforePause = registeredFrameCallbacks();
    expect(callbacksRegisteredBeforePause.length).toBeGreaterThan(0);

    pressKey('KeyP');
    expect(screen.getByTestId('game-state').textContent).toContain('paused');
    const pausedStatus = screen.getByTestId('game-state').textContent;

    expect(serializeVisibleBoard()).toBe(lockDelayBoard);
    expect(screen.getByTestId('score').textContent).toBe(lockDelayScore);
    expect(serializeCells(activeCells())).toBe(lockDelayActive);
    expect(serializeCells(lockedCells())).toBe(lockDelayLocked);

    runFrameCallbacks(
      callbacksRegisteredBeforePause,
      getGravityIntervalMs(1) + LOCK_DELAY_MS + 100_000,
    );
    runAllRegisteredFrames(getGravityIntervalMs(1) + LOCK_DELAY_MS + 101_000);

    expect(screen.getByTestId('game-state').textContent).toBe(pausedStatus);
    expect(screen.getByTestId('score').textContent).toBe(lockDelayScore);
    expect(serializeVisibleBoard()).toBe(lockDelayBoard);
    expect(serializeCells(activeCells())).toBe(lockDelayActive);
    expect(serializeCells(lockedCells())).toBe(lockDelayLocked);

    pressKey('KeyP');
    expect(screen.getByTestId('game-state').textContent).toContain('playing');

    const resumedAtMs = 200_000;

    runNextFrame(resumedAtMs);
    expect(serializeCells(activeCells())).toBe(lockDelayActive);
    expect(serializeCells(lockedCells())).toBe(lockDelayLocked);

    runNextFrame(resumedAtMs + remainingUnpausedLockDelayMs - 1);
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(screen.getByTestId('score').textContent).toBe(lockDelayScore);
    expect(serializeVisibleBoard()).toBe(lockDelayBoard);
    expect(serializeCells(activeCells())).toBe(lockDelayActive);
    expect(serializeCells(lockedCells())).toBe(lockDelayLocked);

    runNextFrame(resumedAtMs + remainingUnpausedLockDelayMs);

    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(serializeVisibleBoard()).not.toBe(lockDelayBoard);
    expect(numericText(screen.getByTestId('score').textContent)).toBeGreaterThan(
      numericText(lockDelayScore),
    );
    expect(activePieceType()).toBe('T');
  });

  test('deterministic line-clear hook has exact score, line, and level values', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    pressKey('KeyR');
    pressKey('Space');

    expect(numericText(screen.getByTestId('score').textContent)).toBe(138);
    expect(numericText(screen.getByTestId('lines').textContent)).toBe(1);
    expect(numericText(screen.getByTestId('level').textContent)).toBe(1);
  });

  test('deterministic blocked-spawn game over saves one visible leaderboard entry and survives remount', async () => {
    window.history.pushState({}, '', '/?seed=blocked-spawn-demo');
    render(<App />);

    pressKey('KeyR');

    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    expect(screen.getByText('Game Over')).not.toBeNull();
    await waitFor(() => expect(leaderboardEntries()).toHaveLength(1));
    expect(leaderboardEntries()[0]?.textContent).toContain('YOU');
    expect(leaderboardEntries()[0]?.textContent).toContain('L1 / 0 lines');
    expect(leaderboardEntries()[0]?.textContent).toContain('0');
    expect(readPersistedLeaderboardEntries()).toHaveLength(1);
    expectExactPersistedHighScore(readPersistedHighScore(), {
      score: 0,
      lines: 0,
      level: 1,
    });

    pressKey('KeyA');
    pressKey('Space');
    await waitFor(() => expect(leaderboardEntries()).toHaveLength(1));
    expect(readPersistedLeaderboardEntries()).toHaveLength(1);

    cleanup();
    window.history.pushState({}, '', '/');
    render(<App />);

    await waitFor(() => expect(leaderboardEntries()).toHaveLength(1));
    expect(leaderboardEntries()[0]?.textContent).toContain('YOU');
    expect(leaderboardEntries()[0]?.textContent).toContain('L1 / 0 lines');
    expect(readPersistedLeaderboardEntries()).toHaveLength(1);
  });

  test('reset leaderboard asks for confirmation, clears visible scores, and reloads empty', async () => {
    seedPersistedScore(750, 9, 3, '2026-05-06T17:00:00.000Z');
    render(<App />);

    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
    expect(screen.getByTestId('leaderboard').textContent).toContain('750');
    expect(screen.getByTestId('high-score').textContent).toContain('750');

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.click(screen.getByTestId('leaderboard-reset'));

    expect(confirm).toHaveBeenCalledWith('Clear local leaderboard and high score?');
    expect(screen.getByTestId('leaderboard').textContent).toContain('750');
    expect(screen.getByTestId('high-score').textContent).toContain('750');
    expect(readPersistedLeaderboardEntries()).toHaveLength(1);

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByTestId('leaderboard-reset'));

    await waitFor(() => expect(leaderboardEntries()).toHaveLength(0));
    expect(screen.getByTestId('leaderboard').textContent).toContain('No scores yet');
    expect(screen.getByTestId('high-score').textContent).toContain('0');
    expect(storageValues.get(LEADERBOARD_KEY)).toBeUndefined();
    expect(storageValues.get(HIGH_SCORE_KEY)).toBeUndefined();

    cleanup();
    render(<App />);

    expect(screen.getByTestId('leaderboard').textContent).toContain('No scores yet');
    expect(screen.getByTestId('high-score').textContent).toContain('0');
  });

  test('blocked storage and audio hooks degrade visibly in test mode without blocking game over flow', async () => {
    window.history.pushState({}, '', '/?storage=blocked&audio=blocked&seed=blocked-spawn-demo');
    render(<App />);

    pressKey('KeyM');
    pressKey('KeyR');

    expect(screen.getByTestId('audio-status').textContent).toMatch(/disabled|unavailable/);
    expect(screen.getByTestId('storage-status').textContent).toContain('session memory');
    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    await waitFor(() => expect(screen.getByTestId('leaderboard').textContent).toContain('YOU'));
  });

  test('audio mute button toggles visible sound status without changing gameplay state', () => {
    render(<App />);

    expect(screen.getByTestId('audio-status').textContent).toContain('ready');

    fireEvent.click(screen.getByTestId('audio-toggle'));
    expect(screen.getByTestId('audio-status').textContent).toContain('muted');

    pressKey('KeyR');
    pressKey('KeyA');

    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(activeCells()).toHaveLength(4);
    expect(screen.getByTestId('audio-status').textContent).toContain('muted');

    fireEvent.click(screen.getByTestId('audio-toggle'));
    expect(screen.getByTestId('audio-status').textContent).toContain('ready');
  });

  test('shows unavailable audio immediately when Web Audio constructors are missing before gameplay', () => {
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(window, 'webkitAudioContext', {
      configurable: true,
      value: undefined,
    });

    render(<App />);

    expect(screen.getByTestId('audio-status').textContent).toContain('unavailable');
    expect(screen.getByTestId('game-state').textContent).toContain('ready');
    expect(activeCells()).toHaveLength(0);
    expect(frameCallbacks.size).toBe(0);
  });

  test('audio resume failure disables sound while gameplay continues', async () => {
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: SuspendedRejectingAudioContext,
    });
    render(<App />);

    pressKey('KeyR');
    pressKey('KeyA');

    await waitFor(() =>
      expect(screen.getByTestId('audio-status').textContent).toContain('disabled'),
    );
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(activeCells()).toHaveLength(4);
  });

  test('query hook controls are ignored outside test mode unless VITE_E2E explicitly enables them', () => {
    expect(
      readShellOptionsFromSearch('?seed=line-clear-demo&storage=blocked&audio=blocked', {
        MODE: 'production',
      }),
    ).toEqual({
      seed: '',
      storageBlocked: false,
      audioBlocked: false,
    });
    expect(
      readShellOptionsFromSearch('?seed=blocked-spawn-demo&storage=blocked&audio=blocked', {
        MODE: 'production',
        VITE_E2E: '1',
      }),
    ).toEqual({
      seed: 'blocked-spawn-demo',
      storageBlocked: true,
      audioBlocked: true,
    });
  });

  test('falls back to session storage if localStorage persistence throws during game-over save', async () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        clear: () => undefined,
        getItem: () => null,
        removeItem: () => undefined,
        setItem: () => {
          throw new Error('blocked');
        },
      },
    });
    window.history.pushState({}, '', '/?seed=blocked-spawn-demo');
    render(<App />);

    pressKey('KeyR');

    await waitFor(() =>
      expect(screen.getByTestId('storage-status').textContent).toContain('session memory'),
    );
    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
  });

  test('restart via R works from ready, playing, paused, and game-over states with visible board and score reset', () => {
    render(<App />);

    expect(screen.getByTestId('game-state').textContent).toContain('ready');
    pressKey('KeyR');
    const firstStart = serializeCells(activeCells());
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(numericText(screen.getByTestId('score').textContent)).toBe(0);

    pressKey('KeyS');
    expect(numericText(screen.getByTestId('score').textContent)).toBe(1);
    pressKey('KeyR');
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(numericText(screen.getByTestId('score').textContent)).toBe(0);
    expect(serializeCells(activeCells())).toBe(firstStart);

    pressKey('KeyS');
    pressKey('KeyP');
    expect(screen.getByTestId('game-state').textContent).toContain('paused');
    pressKey('KeyR');
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(numericText(screen.getByTestId('score').textContent)).toBe(0);
    expect(screen.queryByText('Paused')).toBeNull();

    hardDropUntilGameOver();
    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    expect(numericText(screen.getByTestId('score').textContent)).toBeGreaterThan(0);
    expect(activeCells()).toHaveLength(0);
    expect(lockedCells().length).toBeGreaterThan(0);
    const gameOverBoard = serializeVisibleBoard();
    const gameOverScore = screen.getByTestId('score').textContent;

    pressKey('KeyR');
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(numericText(screen.getByTestId('score').textContent)).toBe(0);
    expect(screen.getByTestId('score').textContent).not.toBe(gameOverScore);
    expect(activeCells()).toHaveLength(4);
    expect(lockedCells()).toHaveLength(0);
    expect(serializeCells(activeCells())).toBe(firstStart);
    expect(serializeVisibleBoard()).not.toBe(gameOverBoard);
    expect(screen.queryByText('Game Over')).toBeNull();
  });
});

function pressKey(code: string): void {
  act(() => {
    fireEvent.keyDown(window, { code });
    fireEvent.keyUp(window, { code });
  });
}

function readBoardCell(index: number): BoardCellSnapshot {
  const cell = screen.getAllByTestId('board-cell')[index] as HTMLElement | undefined;

  if (cell === undefined) {
    throw new Error(`Missing board cell ${index}`);
  }

  return readCell(cell);
}

function readCell(cell: HTMLElement): BoardCellSnapshot {
  return {
    x: Number(cell.dataset.x),
    y: Number(cell.dataset.y),
    kind: cell.dataset.cellKind ?? '',
    piece: cell.dataset.piece ?? '',
    className: cell.className,
    ariaLabel: cell.getAttribute('aria-label') ?? '',
  };
}

function boardCells(kind: string): BoardCellSnapshot[] {
  return screen
    .getAllByTestId('board-cell')
    .map((cell) => readCell(cell))
    .filter((cell) => cell.kind === kind)
    .sort(compareCells);
}

function activeCells(): BoardCellSnapshot[] {
  return boardCells('active');
}

function ghostCells(): BoardCellSnapshot[] {
  return boardCells('ghost');
}

function lockedCells(): BoardCellSnapshot[] {
  return boardCells('locked');
}

function expectActiveCellMetadata(cells: readonly BoardCellSnapshot[]): void {
  expect(cells).toHaveLength(4);
  expect(cells.every((cell) => cell.kind === 'active')).toBe(true);
  expect(cells.every((cell) => cell.piece.length === 1)).toBe(true);
  expect(cells.every((cell) => cell.className.includes('board-cell--active'))).toBe(true);
  expect(cells.every((cell) => cell.className.includes('board-cell--filled'))).toBe(true);
  expect(cells.every((cell) => cell.ariaLabel.includes('active'))).toBe(true);
}

function activePieceType(): string {
  const pieces = new Set(activeCells().map((cell) => cell.piece));

  return pieces.size === 1 ? ([...pieces][0] ?? '') : '';
}

function holdPieceLabel(): string {
  const holdPanel = screen.getByTestId('hold-piece');
  const heldPiece = within(holdPanel).queryByLabelText(/^[IJLOSTZ] piece$/);

  return heldPiece?.getAttribute('aria-label') ?? 'Empty';
}

function nextPieceLabels(): string[] {
  return within(screen.getByTestId('next-queue'))
    .queryAllByLabelText(/^[IJLOSTZ] piece$/)
    .map((piece) => piece.getAttribute('aria-label') ?? '');
}

function leaderboardEntries(): HTMLElement[] {
  return screen.queryAllByTestId('leaderboard-entry');
}

function seedPersistedScore(
  score: number,
  lines: number,
  level: number,
  completedAt: string,
): void {
  const leaderboardRecord = {
    name: 'YOU',
    score,
    lines,
    level,
    completedAt,
  };
  const highScoreRecord = {
    score,
    lines,
    level,
    completedAt,
  };

  storageValues.set(LEADERBOARD_KEY, JSON.stringify({ entries: [leaderboardRecord] }));
  storageValues.set(HIGH_SCORE_KEY, JSON.stringify(highScoreRecord));
}

function readPersistedLeaderboardEntries(): readonly unknown[] {
  const payload = storageValues.get(LEADERBOARD_KEY);

  if (payload === undefined) {
    return [];
  }

  const parsed = JSON.parse(payload) as { readonly entries?: readonly unknown[] };

  return parsed.entries ?? [];
}

function readPersistedHighScore(): unknown {
  const payload = storageValues.get(HIGH_SCORE_KEY);

  return payload === undefined ? null : (JSON.parse(payload) as unknown);
}

function expectExactPersistedHighScore(
  value: unknown,
  expected: { readonly score: number; readonly lines: number; readonly level: number },
): void {
  const record = value as Record<string, unknown>;

  expect(Object.keys(record).sort()).toEqual(['completedAt', 'level', 'lines', 'score']);
  expect(record).toEqual({
    ...expected,
    completedAt: record.completedAt,
  });
  expect(typeof record.completedAt).toBe('string');
}

function coordinates(cells: readonly BoardCellSnapshot[]): Array<{ x: number; y: number }> {
  return cells.map((cell) => ({ x: cell.x, y: cell.y }));
}

function translateCoordinates(
  cells: readonly BoardCellSnapshot[],
  offsetX: number,
  offsetY: number,
): Array<{ x: number; y: number }> {
  return cells
    .map((cell) => ({ x: cell.x + offsetX, y: cell.y + offsetY }))
    .sort(compareCoordinates);
}

function serializeCells(cells: readonly BoardCellSnapshot[]): string {
  return JSON.stringify(
    [...cells].sort(compareCells).map((cell) => ({
      x: cell.x,
      y: cell.y,
      kind: cell.kind,
      piece: cell.piece,
      className: cell.className,
      ariaLabel: cell.ariaLabel,
    })),
  );
}

function serializeVisibleBoard(): string {
  return serializeCells([...activeCells(), ...ghostCells(), ...lockedCells()]);
}

function serializeCoordinates(cells: readonly BoardCellSnapshot[]): string {
  return JSON.stringify(coordinates([...cells].sort(compareCells)));
}

function noCoordinateOverlap(
  firstCells: readonly BoardCellSnapshot[],
  secondCells: readonly BoardCellSnapshot[],
): boolean {
  const secondCoordinates = new Set(secondCells.map((cell) => `${cell.x},${cell.y}`));

  return firstCells.every((cell) => !secondCoordinates.has(`${cell.x},${cell.y}`));
}

function compareCells(first: BoardCellSnapshot, second: BoardCellSnapshot): number {
  return compareCoordinates(first, second);
}

function compareCoordinates(
  first: { readonly x: number; readonly y: number },
  second: { readonly x: number; readonly y: number },
): number {
  return first.y === second.y ? first.x - second.x : first.y - second.y;
}

function runFrames(timestamps: readonly number[]): void {
  for (const timestamp of timestamps) {
    runNextFrame(timestamp);
  }
}

function registeredFrameCallbacks(): FrameRequestCallback[] {
  return [...frameCallbacks.values()];
}

function runNextFrame(timestamp: number): void {
  const handle = Math.min(...frameCallbacks.keys());
  const callback = frameCallbacks.get(handle);

  if (callback === undefined) {
    throw new Error(`No RAF callback registered for ${timestamp}`);
  }

  frameCallbacks.delete(handle);
  act(() => callback(timestamp));
}

function runAllRegisteredFrames(timestamp: number): void {
  const callbacks = [...frameCallbacks.values()];
  frameCallbacks.clear();

  runFrameCallbacks(callbacks, timestamp);
}

function runFrameCallbacks(callbacks: readonly FrameRequestCallback[], timestamp: number): void {
  for (const callback of callbacks) {
    act(() => callback(timestamp));
  }
}

function softDropUntilActiveStops(maxDrops = BOARD_HEIGHT + 4): BoardCellSnapshot[] {
  let previousCells = serializeCells(activeCells());

  for (let dropIndex = 0; dropIndex < maxDrops; dropIndex += 1) {
    pressKey('KeyS');
    const nextCells = serializeCells(activeCells());

    if (nextCells === previousCells) {
      return activeCells();
    }

    previousCells = nextCells;
  }

  throw new Error('Active piece did not reach a landed lock-delay state');
}

function hardDropUntilGameOver(maxDrops = 250): void {
  for (let dropIndex = 0; dropIndex < maxDrops; dropIndex += 1) {
    if (screen.getByTestId('game-state').textContent?.includes('game over')) {
      return;
    }

    pressKey('Space');
  }

  throw new Error('Hard drops did not reach game over');
}

function numericText(value: string | null): number {
  return Number(value?.replace(/\D/g, '') ?? '0');
}

class TestAudioContext {
  readonly state: AudioContextState = 'running';
  readonly currentTime = 0;
  readonly destination = {} as AudioDestinationNode;

  resume(): Promise<void> {
    return Promise.resolve();
  }

  createOscillator(): OscillatorNode {
    return {
      type: 'sine',
      frequency: {
        setValueAtTime: () => undefined,
      } as unknown as AudioParam,
      connect: () => undefined,
      disconnect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      addEventListener: () => undefined,
    } as unknown as OscillatorNode;
  }

  createGain(): GainNode {
    return {
      gain: {
        cancelScheduledValues: () => undefined,
        setValueAtTime: () => undefined,
        exponentialRampToValueAtTime: () => undefined,
      } as unknown as AudioParam,
      connect: () => undefined,
      disconnect: () => undefined,
    } as unknown as GainNode;
  }
}

class SuspendedRejectingAudioContext {
  readonly state: AudioContextState = 'suspended';
  readonly currentTime = 0;
  readonly destination = {} as AudioDestinationNode;

  resume(): Promise<void> {
    return Promise.reject(new Error('audio resume blocked'));
  }

  createOscillator(): OscillatorNode {
    throw new Error('resume should fail before tone generation');
  }

  createGain(): GainNode {
    throw new Error('resume should fail before gain generation');
  }
}
