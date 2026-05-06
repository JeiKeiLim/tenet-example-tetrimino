import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import App from './App';
import { LEADERBOARD_KEY } from './browser';

let storageValues: Map<string, string>;

describe('App shell', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    storageValues = new Map<string, string>();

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
  });

  afterEach(() => {
    cleanup();
  });

  test('renders the arcade shell with the required board and status regions', () => {
    render(<App />);

    expect(screen.getByTestId('app-shell').textContent).toContain('TETRIS');
    expect(screen.getAllByTestId('board-cell')).toHaveLength(200);
    expect(screen.getByTestId('score').textContent).toContain('0');
    expect(screen.getByTestId('level').textContent).toContain('1');
    expect(screen.getByTestId('lines').textContent).toContain('0');
    expect(screen.getByTestId('hold-piece').textContent).toContain('None');
    expect(screen.getByTestId('next-queue').textContent).toContain('I');
    expect(screen.getByTestId('leaderboard').textContent).toContain('No scores yet');
  });

  test('responds to keyboard start, pause, mute, hold, and hard drop controls', () => {
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });
    expect(screen.getByTestId('game-state').textContent).toContain('playing');

    fireEvent.keyDown(window, { code: 'KeyH' });
    expect(screen.getByTestId('hold-piece').textContent).toContain('T');

    fireEvent.keyDown(window, { code: 'Space' });
    expect(screen.getByTestId('score').textContent).toContain('24');

    fireEvent.keyDown(window, { code: 'KeyP' });
    expect(screen.getByTestId('game-state').textContent).toContain('paused');

    fireEvent.keyDown(window, { code: 'KeyM' });
    expect(screen.getByTestId('audio-status').textContent).toContain('muted');
  });

  test('saves a visible leaderboard entry for the blocked-spawn deterministic shell path', () => {
    window.history.pushState({}, '', '/?seed=blocked-spawn-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });

    expect(screen.getByTestId('game-state').textContent).toContain('game over');
    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
    expect(screen.getByTestId('leaderboard').textContent).toContain('40');
  });

  test('updates visible score and lines for the line-clear deterministic shell path', () => {
    window.history.pushState({}, '', '/?seed=line-clear-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyR' });
    fireEvent.keyDown(window, { code: 'Space' });

    expect(screen.getByTestId('score').textContent).toContain('100');
    expect(screen.getByTestId('lines').textContent).toContain('1');
    expect(screen.getByTestId('level').textContent).toContain('1');
  });

  test('keeps gameplay controls inert while paused and resumes on the next pause command', () => {
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyP' });
    expect(screen.getByTestId('game-state').textContent).toContain('ready');

    fireEvent.keyDown(window, { code: 'KeyR' });
    fireEvent.keyDown(window, { code: 'KeyP' });
    fireEvent.keyDown(window, { code: 'Space' });
    expect(screen.getByTestId('score').textContent).toContain('0');

    fireEvent.keyDown(window, { code: 'KeyP' });
    fireEvent.keyDown(window, { code: 'KeyS' });
    expect(screen.getByTestId('game-state').textContent).toContain('playing');
    expect(screen.getByTestId('score').textContent).toContain('1');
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

  test('shows session storage and disabled audio when browser adapters are blocked', () => {
    window.history.pushState({}, '', '/?storage=blocked&audio=blocked&seed=blocked-spawn-demo');
    render(<App />);

    fireEvent.keyDown(window, { code: 'KeyM' });
    fireEvent.keyDown(window, { code: 'KeyR' });

    expect(screen.getByTestId('audio-status').textContent).toMatch(/disabled|unavailable/);
    expect(screen.getByTestId('storage-status').textContent).toContain('session memory');
    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
  });

  test('falls back to session storage if localStorage persistence throws', () => {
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
    fireEvent.keyDown(window, { code: 'Escape' });

    expect(screen.getByTestId('storage-status').textContent).toContain('session memory');
    expect(screen.getByTestId('leaderboard').textContent).toContain('YOU');
  });
});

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
