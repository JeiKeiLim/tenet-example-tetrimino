import { describe, expect, test } from 'vitest';

import {
  HORIZONTAL_DAS_MS,
  HORIZONTAL_REPEAT_MS,
  SOFT_DROP_REPEAT_MS,
  getKeyboardRepeatTiming,
  mapKeyboardEvent,
  type KeyboardAction,
} from './keyboard';

describe('keyboard adapter', () => {
  test.each([
    ['KeyA', 'a', 'moveLeft'],
    ['KeyD', 'd', 'moveRight'],
    ['KeyS', 's', 'softDrop'],
    ['KeyW', 'w', 'rotateClockwise'],
    ['Space', ' ', 'hardDrop'],
    ['KeyH', 'h', 'hold'],
    ['KeyP', 'p', 'togglePause'],
    ['KeyM', 'm', 'toggleMute'],
    ['KeyR', 'r', 'restart'],
  ] satisfies readonly [string, string, KeyboardAction][])('maps %s to %s', (code, key, action) => {
    expect(mapKeyboardEvent({ code, key })).toMatchObject({
      action,
      preventDefault: true,
    });
  });

  test('uses key fallback values and ignores unrelated keys', () => {
    expect(mapKeyboardEvent({ code: '', key: 'A' })?.action).toBe('moveLeft');
    expect(mapKeyboardEvent({ code: '', key: 'Spacebar' })?.action).toBe('hardDrop');
    expect(mapKeyboardEvent({ code: 'Escape', key: 'Escape' })).toBeNull();
  });

  test('exposes DAS and repeat timing for held horizontal and soft-drop input', () => {
    expect(getKeyboardRepeatTiming('moveLeft')).toEqual({
      initialDelayMs: HORIZONTAL_DAS_MS,
      repeatMs: HORIZONTAL_REPEAT_MS,
    });
    expect(getKeyboardRepeatTiming('moveRight')).toEqual({
      initialDelayMs: 140,
      repeatMs: 55,
    });
    expect(getKeyboardRepeatTiming('softDrop')).toEqual({
      initialDelayMs: 0,
      repeatMs: SOFT_DROP_REPEAT_MS,
    });
    expect(getKeyboardRepeatTiming('hardDrop')).toBeNull();
  });
});
