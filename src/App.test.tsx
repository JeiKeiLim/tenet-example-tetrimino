import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import App from './App';
import { LEADERBOARD_KEY } from './browser';

let storageValues: Map<string, string>;
let frameCallbacks: Map<number, FrameRequestCallback>;
let nextFrameHandle: number;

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
  });

  test('renders the arcade layout with stable board, stats, hold, next queue, and leaderboard regions', () => {
    render(<App />);

    expect(screen.getByTestId('app-shell').textContent).toContain('TETRIS');
    expect(screen.getAllByTestId('board-cell')).toHaveLength(200);
    expect(screen.getByTestId('game-state').textContent).toContain('ready');
    expect(screen.getByTestId('score').textContent).toContain('0');
    expect(screen.getByTestId('level').textContent).toContain('1');
    expect(screen.getByTestId('lines').textContent).toContain('0');
    expect(screen.getByTestId('hold-piece').textContent).toContain('Empty');
    expect(screen.getByTestId('next-queue').textContent).toMatch(/[IJLOSTZ]/);
    expect(screen.getByTestId('leaderboard').textContent).toContain('No scores yet');
  });

  test('starts a playable engine-backed board and exposes active and ghost cells after restart', () => {
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });

    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(screen.getByTestId('game-board').textContent).toMatch(/[IJLOSTZ]/);
    expect(screen.queryByText('R to start')).toBeNull();
    expect(frameCallbacks.size).toBeGreaterThan(0);
  });

  test('keyboard hold and hard drop update observable hold, score, and next queue values', () => {
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });
    fireEvent.keyDown(window, { code: 'KeyH' });

    expect(screen.getByTestId('hold-piece').textContent).not.toContain('Empty');
    const beforeDropScore = numericText(screen.getByTestId('score').textContent);

    fireEvent.keyDown(window, { code: 'Space' });

    expect(numericText(screen.getByTestId('score').textContent)).toBeGreaterThan(beforeDropScore);
    expect(screen.getByTestId('next-queue').textContent).toMatch(/[IJLOSTZ]/);
  });

  test('pause overlay freezes movement and scoring while mute remains available', () => {
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });
    fireEvent.keyDown(window, { code: 'KeyP' });

    expect(screen.getByTestId('game-state').textContent).toContain('paused');
    expect(screen.getByText('Paused')).not.toBeNull();
    const pausedBoard = screen.getByTestId('game-board').textContent;
    const pausedScore = screen.getByTestId('score').textContent;

    fireEvent.keyDown(window, { code: 'KeyA' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'Space' });
    fireEvent.keyDown(window, { code: 'KeyH' });
    fireEvent.keyDown(window, { code: 'KeyS' });

    expect(screen.getByTestId('game-board').textContent).toBe(pausedBoard);
    expect(screen.getByTestId('score').textContent).toBe(pausedScore);

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByTestId('audio-status').textContent).toContain('muted');
    expect(screen.getByTestId('game-state').textContent).toContain('paused');

    fireEvent.keyDown(window, { code: 'KeyP' });
    fireEvent.keyDown(window, { code: 'KeyS' });

    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(numericText(screen.getByTestId('score').textContent)).toBeGreaterThan(
      numericText(pausedScore),
    );
  });

  test('deterministic line-clear hook clears a line and updates score, lines, and level display', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });
    fireEvent.keyDown(window, { code: 'Space' });

    expect(numericText(screen.getByTestId('score').textContent)).toBeGreaterThan(0);
    expect(screen.getByTestId('lines').textContent).toContain('1');
    expect(screen.getByTestId('level').textContent).toContain('1');
  });

  test('deterministic blocked-spawn hook reaches game over and saves one visible leaderboard entry', async () => {
    window.history.pushState({}, '', '/?seed=blocked-spawn-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });

    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    expect(screen.getByText('Game Over')).not.toBeNull();
    await waitFor(() => expect(screen.getByTestId('leaderboard').textContent).toContain('YOU'));

    const persisted = JSON.parse(storageValues.get(LEADERBOARD_KEY) ?? '{"entries":[]}') as {
      entries: Array<{ score: number }>;
    };
    expect(persisted.entries).toHaveLength(1);

    fireEvent.keyDown(window, { code: 'KeyA' });
    fireEvent.keyDown(window, { code: 'Space' });

    await waitFor(() => {
      const nextPersisted = JSON.parse(storageValues.get(LEADERBOARD_KEY) ?? '{"entries":[]}') as {
        entries: Array<{ score: number }>;
      };
      expect(nextPersisted.entries).toHaveLength(1);
    });
  });

  test('loads persisted leaderboard data sorted by score, lines, and recency', () => {
    storageValues.set(
      LEADERBOARD_KEY,
      JSON.stringify({
        entries: [
          { name: 'YOU', score: 100, lines: 2, level: 1, completedAt: '2026-05-06T08:00:00.000Z' },
          { name: 'YOU', score: 100, lines: 4, level: 1, completedAt: '2026-05-06T07:00:00.000Z' },
          { name: 'YOU', score: 100, lines: 4, level: 1, completedAt: '2026-05-06T09:00:00.000Z' },
          { name: 'YOU', score: 40, lines: 0, level: 1, completedAt: '2026-05-06T10:00:00.000Z' },
        ],
      }),
    );

    render(<App />);

    const entries = screen.getAllByTestId('leaderboard-entry');
    expect(entries[0]?.textContent).toContain('4 lines');
    expect(entries[0]?.textContent).toContain('100');
  });

  test('blocked storage and audio hooks degrade visibly without blocking game over flow', async () => {
    window.history.pushState({}, '', '/?storage=blocked&audio=blocked&seed=blocked-spawn-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyM' });
    fireEvent.keyDown(window, { code: 'KeyR' });

    expect(screen.getByTestId('audio-status').textContent).toMatch(/disabled|unavailable/);
    expect(screen.getByTestId('storage-status').textContent).toContain('session memory');
    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    await waitFor(() => expect(screen.getByTestId('leaderboard').textContent).toContain('YOU'));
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

    fireEvent.keyDown(window, { code: 'KeyR' });

    await waitFor(() =>
      expect(screen.getByTestId('storage-status').textContent).toContain('session memory'),
    );
    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
  });
});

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
