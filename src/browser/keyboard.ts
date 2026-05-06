export const HORIZONTAL_DAS_MS = 140;
export const HORIZONTAL_REPEAT_MS = 55;
export const SOFT_DROP_REPEAT_MS = 50;

export type KeyboardAction =
  | 'moveLeft'
  | 'moveRight'
  | 'softDrop'
  | 'rotateClockwise'
  | 'hardDrop'
  | 'hold'
  | 'togglePause'
  | 'toggleMute'
  | 'restart';

export type KeyboardRepeatKind = 'horizontal' | 'softDrop' | 'single';

export interface MappedKeyboardInput {
  readonly action: KeyboardAction;
  readonly preventDefault: boolean;
  readonly repeatKind: KeyboardRepeatKind;
}

export interface KeyboardRepeatTiming {
  readonly initialDelayMs: number;
  readonly repeatMs: number;
}

export interface KeyboardEventLike {
  readonly code: string;
  readonly key: string;
}

const KEY_CODE_ACTIONS: Readonly<Record<string, KeyboardAction>> = {
  KeyA: 'moveLeft',
  KeyD: 'moveRight',
  KeyS: 'softDrop',
  KeyW: 'rotateClockwise',
  Space: 'hardDrop',
  KeyH: 'hold',
  KeyP: 'togglePause',
  KeyM: 'toggleMute',
  KeyR: 'restart',
};

const KEY_VALUE_ACTIONS: Readonly<Record<string, KeyboardAction>> = {
  a: 'moveLeft',
  d: 'moveRight',
  s: 'softDrop',
  w: 'rotateClockwise',
  ' ': 'hardDrop',
  spacebar: 'hardDrop',
  h: 'hold',
  p: 'togglePause',
  m: 'toggleMute',
  r: 'restart',
};

export function mapKeyboardEvent(event: KeyboardEventLike): MappedKeyboardInput | null {
  const action = KEY_CODE_ACTIONS[event.code] ?? KEY_VALUE_ACTIONS[event.key.toLowerCase()];

  if (action === undefined) {
    return null;
  }

  return {
    action,
    preventDefault: true,
    repeatKind: getRepeatKind(action),
  };
}

export function getKeyboardRepeatTiming(action: KeyboardAction): KeyboardRepeatTiming | null {
  const repeatKind = getRepeatKind(action);

  if (repeatKind === 'horizontal') {
    return {
      initialDelayMs: HORIZONTAL_DAS_MS,
      repeatMs: HORIZONTAL_REPEAT_MS,
    };
  }

  if (repeatKind === 'softDrop') {
    return {
      initialDelayMs: 0,
      repeatMs: SOFT_DROP_REPEAT_MS,
    };
  }

  return null;
}

function getRepeatKind(action: KeyboardAction): KeyboardRepeatKind {
  if (action === 'moveLeft' || action === 'moveRight') {
    return 'horizontal';
  }

  return action === 'softDrop' ? 'softDrop' : 'single';
}
