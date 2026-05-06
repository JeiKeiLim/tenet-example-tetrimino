import { GRAVITY_LEVEL_STEP_MS, LEVEL_ONE_GRAVITY_MS, MIN_GRAVITY_MS } from './constants';

const lineClearScores = {
  0: 0,
  1: 100,
  2: 300,
  3: 500,
  4: 800,
} as const;

export type LineClearCount = keyof typeof lineClearScores;

export function getLineClearScore(linesCleared: number, level: number): number {
  if (!isLineClearCount(linesCleared)) {
    return 0;
  }

  return lineClearScores[linesCleared] * level;
}

export function getLevelForLines(lines: number): number {
  return Math.floor(Math.max(0, lines) / 10) + 1;
}

export function getGravityIntervalMs(level: number): number {
  return Math.max(
    MIN_GRAVITY_MS,
    LEVEL_ONE_GRAVITY_MS - (Math.max(1, level) - 1) * GRAVITY_LEVEL_STEP_MS,
  );
}

export function getSoftDropScore(cellsDropped: number): number {
  return Math.max(0, cellsDropped);
}

export function getHardDropScore(cellsDropped: number): number {
  return Math.max(0, cellsDropped) * 2;
}

function isLineClearCount(linesCleared: number): linesCleared is LineClearCount {
  return Number.isInteger(linesCleared) && linesCleared >= 0 && linesCleared <= 4;
}
