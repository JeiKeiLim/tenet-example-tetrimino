import { TETROMINO_TYPES } from './constants';
import type { TetrominoType } from './types';

export interface SevenBagRandomizer {
  readonly seed: number;
  readonly bag: readonly TetrominoType[];
  readonly scriptedPieces: readonly TetrominoType[];
  readonly scriptedIndex: number;
}

export interface DrawResult {
  readonly piece: TetrominoType;
  readonly randomizer: SevenBagRandomizer;
}

export function createSevenBagRandomizer(
  seed: string | number = 'tetris',
  scriptedPieces: readonly TetrominoType[] = [],
): SevenBagRandomizer {
  return {
    seed: normalizeSeed(seed),
    bag: [],
    scriptedPieces: [...scriptedPieces],
    scriptedIndex: 0,
  };
}

export function drawFromSevenBag(randomizer: SevenBagRandomizer): DrawResult {
  if (randomizer.scriptedIndex < randomizer.scriptedPieces.length) {
    const piece = randomizer.scriptedPieces[randomizer.scriptedIndex];

    return {
      piece,
      randomizer: {
        ...randomizer,
        scriptedIndex: randomizer.scriptedIndex + 1,
      },
    };
  }

  const filled =
    randomizer.bag.length > 0
      ? randomizer
      : {
          ...randomizer,
          ...shuffleBag(randomizer.seed),
        };
  const [piece, ...bag] = filled.bag;

  return {
    piece,
    randomizer: {
      ...filled,
      bag,
    },
  };
}

export function drawPieces(
  randomizer: SevenBagRandomizer,
  count: number,
): { readonly pieces: TetrominoType[]; readonly randomizer: SevenBagRandomizer } {
  const pieces: TetrominoType[] = [];
  let nextRandomizer = randomizer;

  for (let index = 0; index < count; index += 1) {
    const draw = drawFromSevenBag(nextRandomizer);
    pieces.push(draw.piece);
    nextRandomizer = draw.randomizer;
  }

  return {
    pieces,
    randomizer: nextRandomizer,
  };
}

function shuffleBag(seed: number): Pick<SevenBagRandomizer, 'bag' | 'seed'> {
  const bag = [...TETROMINO_TYPES];
  let nextSeed = seed;

  for (let index = bag.length - 1; index > 0; index -= 1) {
    const random = nextRandom(nextSeed);
    nextSeed = random.seed;
    const swapIndex = Math.floor(random.value * (index + 1));
    [bag[index], bag[swapIndex]] = [bag[swapIndex], bag[index]];
  }

  return {
    bag,
    seed: nextSeed,
  };
}

function normalizeSeed(seed: string | number): number {
  if (typeof seed === 'number') {
    return seed >>> 0;
  }

  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function nextRandom(seed: number): { readonly seed: number; readonly value: number } {
  const nextSeed = (seed + 0x6d2b79f5) >>> 0;
  let value = nextSeed;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

  return {
    seed: nextSeed,
    value: ((value ^ (value >>> 14)) >>> 0) / 4294967296,
  };
}
