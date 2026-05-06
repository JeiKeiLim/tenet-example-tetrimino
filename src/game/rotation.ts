import { canPlacePiece } from './board';
import type { ActivePiece, Board, Position, RotationState, TetrominoType } from './types';

type RotationTransition = '0>R' | 'R>0' | 'R>2' | '2>R' | '2>L' | 'L>2' | 'L>0' | '0>L';
type KickTable = Readonly<Record<RotationTransition, readonly Position[]>>;

const rotationOrder = ['0', 'R', '2', 'L'] as const satisfies readonly RotationState[];

export const JLSTZ_KICKS: KickTable = {
  '0>R': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: -1 },
    { x: 0, y: 2 },
    { x: -1, y: 2 },
  ],
  'R>0': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: -2 },
    { x: 1, y: -2 },
  ],
  'R>2': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: -2 },
    { x: 1, y: -2 },
  ],
  '2>R': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: -1 },
    { x: 0, y: 2 },
    { x: -1, y: 2 },
  ],
  '2>L': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: -1 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
  ],
  'L>2': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: -2 },
    { x: -1, y: -2 },
  ],
  'L>0': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: -2 },
    { x: -1, y: -2 },
  ],
  '0>L': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: -1 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
  ],
};

export const I_KICKS: KickTable = {
  '0>R': [
    { x: 0, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 1 },
    { x: 1, y: -2 },
  ],
  'R>0': [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: -1 },
    { x: -1, y: 2 },
  ],
  'R>2': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: -2 },
    { x: 2, y: 1 },
  ],
  '2>R': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: 2 },
    { x: -2, y: -1 },
  ],
  '2>L': [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: -1 },
    { x: -1, y: 2 },
  ],
  'L>2': [
    { x: 0, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 1 },
    { x: 1, y: -2 },
  ],
  'L>0': [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: -2, y: 0 },
    { x: 1, y: 2 },
    { x: -2, y: -1 },
  ],
  '0>L': [
    { x: 0, y: 0 },
    { x: -1, y: 0 },
    { x: 2, y: 0 },
    { x: -1, y: -2 },
    { x: 2, y: 1 },
  ],
};

export type RotationDirection = 'clockwise' | 'counterclockwise';

export function nextRotationState(
  rotation: RotationState,
  direction: RotationDirection,
): RotationState {
  const currentIndex = rotationOrder.indexOf(rotation);
  const offset = direction === 'clockwise' ? 1 : -1;
  const nextIndex = (currentIndex + offset + rotationOrder.length) % rotationOrder.length;

  return rotationOrder[nextIndex];
}

export function getKickTests(
  type: TetrominoType,
  from: RotationState,
  to: RotationState,
): readonly Position[] {
  if (type === 'O' || from === to) {
    return [{ x: 0, y: 0 }];
  }

  const transition = `${from}>${to}` as RotationTransition;

  return type === 'I' ? I_KICKS[transition] : JLSTZ_KICKS[transition];
}

export function rotatePieceWithKicks(
  board: Board,
  piece: ActivePiece,
  direction: RotationDirection,
): ActivePiece | null {
  const nextRotation = nextRotationState(piece.rotation, direction);

  for (const kick of getKickTests(piece.type, piece.rotation, nextRotation)) {
    const candidate: ActivePiece = {
      ...piece,
      rotation: nextRotation,
      position: {
        x: piece.position.x + kick.x,
        y: piece.position.y + kick.y,
      },
    };

    if (canPlacePiece(board, candidate)) {
      return candidate;
    }
  }

  return null;
}
