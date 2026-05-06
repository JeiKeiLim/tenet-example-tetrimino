export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type RotationState = '0' | 'R' | '2' | 'L';

export interface Position {
  readonly x: number;
  readonly y: number;
}

export type BoardCell = TetrominoType | null;

export type Board = BoardCell[][];

export interface ActivePiece {
  readonly type: TetrominoType;
  readonly rotation: RotationState;
  readonly position: Position;
}

export type EngineStatus = 'ready' | 'playing' | 'paused' | 'game over';

export type EngineEventName =
  | 'move'
  | 'rotate'
  | 'hold'
  | 'softDrop'
  | 'hardDrop'
  | 'lock'
  | 'lineClear'
  | 'tetris'
  | 'levelUp'
  | 'pause'
  | 'resume'
  | 'gameOver';

export interface FinishedGame {
  readonly score: number;
  readonly lines: number;
  readonly level: number;
}
