import { BOARD_HEIGHT, BOARD_WIDTH } from './constants';
import { getPieceCells } from './tetrominoes';
import type { ActivePiece, Board, BoardCell, Position } from './types';

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_HEIGHT }, () =>
    Array.from<BoardCell>({ length: BOARD_WIDTH }).fill(null),
  );
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function isVisibleCell(position: Position): boolean {
  return (
    position.x >= 0 && position.x < BOARD_WIDTH && position.y >= 0 && position.y < BOARD_HEIGHT
  );
}

export function isBoardSized(board: Board): boolean {
  return board.length === BOARD_HEIGHT && board.every((row) => row.length === BOARD_WIDTH);
}

export function isBlockedCell(board: Board, position: Position): boolean {
  if (position.x < 0 || position.x >= BOARD_WIDTH || position.y >= BOARD_HEIGHT) {
    return true;
  }

  if (position.y < 0) {
    return false;
  }

  return board[position.y]?.[position.x] !== null;
}

export function canPlacePiece(board: Board, piece: ActivePiece): boolean {
  return getPieceCells(piece).every((cell) => !isBlockedCell(board, cell));
}

export function translatePiece(piece: ActivePiece, offset: Position): ActivePiece {
  return {
    ...piece,
    position: {
      x: piece.position.x + offset.x,
      y: piece.position.y + offset.y,
    },
  };
}

export function isPieceLanded(board: Board, piece: ActivePiece): boolean {
  return !canPlacePiece(board, translatePiece(piece, { x: 0, y: 1 }));
}

export function mergePiece(board: Board, piece: ActivePiece): Board {
  const nextBoard = cloneBoard(board);

  for (const cell of getPieceCells(piece)) {
    if (isVisibleCell(cell)) {
      nextBoard[cell.y][cell.x] = piece.type;
    }
  }

  return nextBoard;
}

export interface LineClearResult {
  readonly board: Board;
  readonly linesCleared: number;
}

export function clearFullLines(board: Board): LineClearResult {
  const openRows = board.filter((row) => row.some((cell) => cell === null));
  const linesCleared = BOARD_HEIGHT - openRows.length;
  const emptyRows = Array.from({ length: linesCleared }, () =>
    Array.from<BoardCell>({ length: BOARD_WIDTH }).fill(null),
  );

  return {
    board: [...emptyRows, ...openRows.map((row) => [...row])],
    linesCleared,
  };
}

export function createBoardWithCells(
  cells: readonly (Position & { readonly type: NonNullable<BoardCell> })[],
): Board {
  const board = createEmptyBoard();

  for (const cell of cells) {
    if (isVisibleCell(cell)) {
      board[cell.y][cell.x] = cell.type;
    }
  }

  return board;
}
