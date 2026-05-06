import { expect, test, type Page } from '@playwright/test';

const cellCount = 200;
const desktopViewports = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

interface CellSnapshot {
  readonly x: string;
  readonly y: string;
  readonly kind: string;
  readonly piece: string;
  readonly className: string;
  readonly ariaLabel: string;
}

interface BoxSnapshot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function clearBrowserState(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
}

test.beforeEach(async ({ page }) => {
  await clearBrowserState(page);
});

test('fresh load shows the arcade Tetris layout without auth or backend prompt', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('game-board')).toBeVisible();
  await expect(page.getByTestId('board-cell')).toHaveCount(cellCount);
  await expect(page.getByLabel('Stats and hold')).toBeVisible();
  await expect(page.getByLabel('Game board')).toBeVisible();
  await expect(page.getByLabel('Next queue and leaderboard')).toBeVisible();
  await expect(page.getByLabel('Keyboard controls')).toBeVisible();
  await expect(page.getByTestId('score')).toContainText('0');
  await expect(page.getByTestId('level')).toContainText('1');
  await expect(page.getByTestId('lines')).toContainText('0');
  await expect(page.getByTestId('hold-piece')).toBeVisible();
  await expect(page.getByTestId('next-queue')).toBeVisible();
  await expect(page.getByTestId('leaderboard')).toBeVisible();
  await expect(page.getByText(/sign in|log in|password|token/i)).toHaveCount(0);
});

test('keyboard play moves, rotates, hard drops, and holds without scrolling the page', async ({
  page,
}) => {
  await page.goto('/?seed=line-clear-demo');
  await page.keyboard.press('R');

  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
  await page.keyboard.press('KeyH');
  const beforeMove = await cellsByKind(page, 'active');
  const initialScore = await page.getByTestId('score').innerText();
  const initialScroll = await page.evaluate(() => window.scrollY);

  await page.keyboard.press('KeyA');
  expect(coordinates(await cellsByKind(page, 'active'))).toEqual(
    translateCoordinates(beforeMove, -1, 0),
  );
  await page.keyboard.press('KeyD');
  expect(coordinates(await cellsByKind(page, 'active'))).toEqual(coordinates(beforeMove));
  const beforeRotate = await cellsByKind(page, 'active');
  await page.keyboard.press('KeyW');
  expect(coordinates(await cellsByKind(page, 'active'))).not.toEqual(coordinates(beforeRotate));
  const beforeSoftDropScore = await metricValue(page, 'score');
  await page.keyboard.press('KeyS');
  expect(await metricValue(page, 'score')).toBe(beforeSoftDropScore + 1);
  await page.keyboard.press('Space');

  await expect(page.getByTestId('hold-piece')).not.toBeEmpty();
  await expect(page.getByTestId('score')).not.toHaveText(initialScore);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(initialScroll);
});

test('pause freezes gameplay until resumed and mute toggles independently', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('R');
  await page.keyboard.press('KeyP');

  await expect(page.getByTestId('game-state')).toContainText(/paused/i);
  const pausedBoard = await occupiedCells(page);
  const pausedScore = await page.getByTestId('score').innerText();

  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyW');
  await page.keyboard.press('KeyS');
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(700);

  await expect(page.getByTestId('score')).toHaveText(pausedScore);
  expect(await occupiedCells(page)).toEqual(pausedBoard);

  await page.keyboard.press('KeyM');
  await expect(page.getByTestId('audio-status')).toContainText(/muted/i);
  await expect(page.getByTestId('game-state')).toContainText(/paused/i);

  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
});

test('seeded line clear updates score, lines, and level-visible values', async ({ page }) => {
  await page.goto('/?seed=line-clear-demo');
  await page.keyboard.press('R');

  const initialScore = Number((await page.getByTestId('score').innerText()).replace(/\D/g, ''));
  const initialLines = Number((await page.getByTestId('lines').innerText()).replace(/\D/g, ''));

  await page.keyboard.press('Space');

  expect(initialScore).toBe(0);
  expect(initialLines).toBe(0);
  await expect.poll(() => metricValue(page, 'score')).toBe(138);
  await expect.poll(() => metricValue(page, 'lines')).toBe(1);
  await expect.poll(() => metricValue(page, 'level')).toBe(1);
});

test('game over saves a top-10 local leaderboard entry and survives reload', async ({ page }) => {
  await page.goto('/?seed=blocked-spawn-demo');
  await page.keyboard.press('R');

  await expect(page.getByTestId('game-state')).toContainText(/game over/i);
  await expect(page.getByTestId('leaderboard')).toContainText('YOU');

  const firstScore = await page
    .getByTestId('leaderboard')
    .locator('[data-testid="leaderboard-entry"]')
    .first()
    .innerText();
  await page.reload();

  await expect(
    page.getByTestId('leaderboard').locator('[data-testid="leaderboard-entry"]').first(),
  ).toContainText(firstScore.replace(/\s+/g, ' ').trim().split(' ').at(-1) ?? '');

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Clear local leaderboard');
    await dialog.accept();
  });
  await page.getByTestId('leaderboard-reset').click();
  await expect(page.getByTestId('leaderboard-entry')).toHaveCount(0);
  await expect(page.getByTestId('leaderboard')).toContainText('No scores yet');

  await page.reload();
  await expect(page.getByTestId('leaderboard-entry')).toHaveCount(0);
  await expect(page.getByTestId('leaderboard')).toContainText('No scores yet');
});

test('configured host and port are used by the running acceptance server', async ({
  page,
  baseURL,
}) => {
  await page.goto('/');
  const url = new URL(baseURL!);

  expect(url.hostname).toBe(process.env.HOST ?? '127.0.0.1');
  expect(url.port).toBe(process.env.PORT ?? '5173');
  await expect(page.getByTestId('app-shell')).toBeVisible();
});

test('acceptance server serves the production Vite bundle', async ({ request, baseURL }) => {
  const response = await request.get(baseURL!);
  const html = await response.text();

  expect(response.status()).toBe(200);
  expect(html).toContain('type="module" crossorigin');
  expect(html).toContain('/assets/');
  expect(html).not.toContain('/@vite/client');
  expect(html).not.toContain('/src/main.tsx');
});

test('desktop board footprint and side panels stay stable across overlays, scoring, game over, and leaderboard updates', async ({
  page,
}) => {
  for (const viewport of desktopViewports) {
    await page.setViewportSize(viewport);
    await page.goto('/?seed=line-clear-demo');

    const board = await boardBox(page);
    const score = await page.getByTestId('score').boundingBox();
    const holdPanel = await page.getByTestId('hold-piece').boundingBox();
    const nextPanel = await page.getByTestId('next-queue').boundingBox();
    const leaderboard = await page.getByTestId('leaderboard').boundingBox();

    expect(score).not.toBeNull();
    expect(holdPanel).not.toBeNull();
    expect(nextPanel).not.toBeNull();
    expect(leaderboard).not.toBeNull();
    expect(board.width).toBeGreaterThan(250);
    expect(board.height).toBeGreaterThan(board.width);
    expect(score!.x + score!.width <= board.x || score!.x >= board.x + board.width).toBeTruthy();
    expect(
      holdPanel!.x + holdPanel!.width <= board.x || holdPanel!.x >= board.x + board.width,
    ).toBeTruthy();
    expect(
      nextPanel!.x >= board.x + board.width || nextPanel!.x + nextPanel!.width <= board.x,
    ).toBeTruthy();
    expect(
      leaderboard!.x >= board.x + board.width || leaderboard!.x + leaderboard!.width <= board.x,
    ).toBeTruthy();

    await page.keyboard.press('R');
    await expectStableBox(page, board);

    await page.keyboard.press('KeyP');
    await expect(page.getByText('Paused')).toBeVisible();
    await expectStableBox(page, board);

    await page.keyboard.press('KeyP');
    await page.keyboard.press('Space');
    await expect.poll(() => metricValue(page, 'score')).toBe(138);
    await expectStableBox(page, board);

    await page.goto('/?seed=blocked-spawn-demo');
    const readyBlockedBox = await boardBox(page);
    await page.keyboard.press('R');
    await expect(page.getByText('Game Over')).toBeVisible();
    await expectStableBox(page, readyBlockedBox);
    await expect(page.getByTestId('leaderboard')).toContainText('YOU');
    await expectStableBox(page, readyBlockedBox);
  }
});

test('blocked storage degrades to session leaderboard without crashing', async ({ page }) => {
  await page.goto('/?storage=blocked&seed=blocked-spawn-demo');
  await page.keyboard.press('R');

  await expect(page.getByTestId('storage-status')).toContainText(/session|unavailable|memory/i);
  await expect(page.getByTestId('leaderboard')).toContainText('YOU');
  await expect(page.getByTestId('game-state')).toContainText(/game over/i);
});

test('blocked audio disables sound without blocking gameplay', async ({ page }) => {
  await page.goto('/?audio=blocked');
  await page.keyboard.press('R');
  await page.keyboard.press('KeyM');
  await page.keyboard.press('Space');

  await expect(page.getByTestId('audio-status')).toContainText(/disabled|muted|unavailable/i);
  await expect(page.getByTestId('game-state')).toContainText(/playing|game over/i);
});

test('production page does not request remote runtime assets or APIs', async ({ page }) => {
  const remoteRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
      remoteRequests.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.getByTestId('app-shell')).toBeVisible();
  expect(remoteRequests).toEqual([]);
});

async function occupiedCells(page: Page): Promise<CellSnapshot[]> {
  return page.getByTestId('board-cell').evaluateAll((cells) =>
    cells
      .map((cell) => {
        const element = cell as HTMLElement;

        return {
          x: element.dataset.x ?? '',
          y: element.dataset.y ?? '',
          kind: element.dataset.cellKind ?? '',
          piece: element.dataset.piece ?? '',
          className: element.className,
          ariaLabel: element.getAttribute('aria-label') ?? '',
        };
      })
      .filter((cell) => cell.kind !== 'empty')
      .sort((first, second) => {
        const firstX = Number(first.x);
        const firstY = Number(first.y);
        const secondX = Number(second.x);
        const secondY = Number(second.y);

        return firstY === secondY ? firstX - secondX : firstY - secondY;
      }),
  );
}

async function cellsByKind(page: Page, kind: string): Promise<CellSnapshot[]> {
  return (await occupiedCells(page)).filter((cell) => cell.kind === kind);
}

function coordinates(cells: readonly CellSnapshot[]): Array<{ x: number; y: number }> {
  return cells.map((cell) => ({ x: Number(cell.x), y: Number(cell.y) }));
}

function translateCoordinates(
  cells: readonly CellSnapshot[],
  offsetX: number,
  offsetY: number,
): Array<{ x: number; y: number }> {
  return coordinates(cells)
    .map((cell) => ({ x: cell.x + offsetX, y: cell.y + offsetY }))
    .sort(compareCoordinates);
}

function compareCoordinates(
  first: { readonly x: number; readonly y: number },
  second: { readonly x: number; readonly y: number },
): number {
  return first.y === second.y ? first.x - second.x : first.y - second.y;
}

async function metricValue(page: Page, testId: 'score' | 'lines' | 'level'): Promise<number> {
  return Number((await page.getByTestId(testId).innerText()).replace(/\D/g, ''));
}

async function boardBox(page: Page): Promise<BoxSnapshot> {
  const box = await page.getByTestId('game-board').boundingBox();

  if (box === null) {
    throw new Error('Game board has no bounding box');
  }

  return box;
}

async function expectStableBox(page: Page, expected: BoxSnapshot): Promise<void> {
  const actual = await boardBox(page);

  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(actual.width - expected.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(actual.height - expected.height)).toBeLessThanOrEqual(1);
}
