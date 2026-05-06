import { expect, test } from '@playwright/test';

const cellCount = 200;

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
  await page.goto('/');
  await page.keyboard.press('R');

  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
  const initialScore = await page.getByTestId('score').innerText();
  const initialScroll = await page.evaluate(() => window.scrollY);

  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyW');
  await page.keyboard.press('KeyH');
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
  const pausedBoard = await page.getByTestId('game-board').textContent();
  const pausedScore = await page.getByTestId('score').innerText();

  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyD');
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);

  await expect(page.getByTestId('score')).toHaveText(pausedScore);
  expect(await page.getByTestId('game-board').textContent()).toBe(pausedBoard);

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

  await expect
    .poll(async () => Number((await page.getByTestId('score').innerText()).replace(/\D/g, '')))
    .toBeGreaterThan(initialScore);
  await expect
    .poll(async () => Number((await page.getByTestId('lines').innerText()).replace(/\D/g, '')))
    .toBeGreaterThan(initialLines);
  await expect(page.getByTestId('level')).toContainText(/\d+/);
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

test('desktop viewports do not overlap board, panels, or text', async ({ page }) => {
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');

    const board = await page.getByTestId('game-board').boundingBox();
    const score = await page.getByTestId('score').boundingBox();
    const leaderboard = await page.getByTestId('leaderboard').boundingBox();

    expect(board).not.toBeNull();
    expect(score).not.toBeNull();
    expect(leaderboard).not.toBeNull();
    expect(board!.width).toBeGreaterThan(250);
    expect(board!.height).toBeGreaterThan(board!.width);
    expect(score!.x + score!.width <= board!.x || score!.x >= board!.x + board!.width).toBeTruthy();
    expect(
      leaderboard!.x >= board!.x + board!.width || leaderboard!.x + leaderboard!.width <= board!.x,
    ).toBeTruthy();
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
