import type { TetrominoType } from './types';

export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 20;
export const BOARD_CELL_COUNT = BOARD_WIDTH * BOARD_HEIGHT;

export const TETROMINO_TYPES = [
  'I',
  'O',
  'T',
  'S',
  'Z',
  'J',
  'L',
] as const satisfies readonly TetrominoType[];

export const DEFAULT_NEXT_QUEUE_SIZE = 5;

export const LOCK_DELAY_MS = 500;
export const LEVEL_ONE_GRAVITY_MS = 800;
export const GRAVITY_LEVEL_STEP_MS = 60;
export const MIN_GRAVITY_MS = 80;
