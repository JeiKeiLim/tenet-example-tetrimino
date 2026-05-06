import { expect, test, type Locator, type Page, type Request } from '@playwright/test';

const cellCount = 200;
const desktopViewports = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;
const collapsedViewports = [
  { width: 900, height: 760 },
  { width: 390, height: 844 },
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

interface RequestSnapshot {
  readonly method: string;
  readonly reason: string;
  readonly resourceType: string;
  readonly url: string;
}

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

test('restart key starts gameplay immediately after production navigation settles', async ({
  page,
}) => {
  await page.goto('/?seed=line-clear-demo');
  await page.keyboard.press('R');

  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
  await expect(page.locator('.board-overlay')).toHaveCount(0);
  await expect.poll(() => cellsByKind(page, 'active').then((cells) => cells.length)).toBe(4);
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
  const pausedScore = await metricValue(page, 'score');

  await page.keyboard.press('KeyA');
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyW');
  await page.keyboard.press('KeyS');
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyH');
  await page.waitForTimeout(700);

  await expect.poll(() => metricValue(page, 'score')).toBe(pausedScore);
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
    const leftPanel = await requiredBox(page.getByLabel('Stats and hold'), 'left panel');
    const rightPanel = await requiredBox(
      page.getByLabel('Next queue and leaderboard'),
      'right panel',
    );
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
    expectNoBoxOverlap(leftPanel, board, `left panel and board at ${viewport.width}`);
    expectNoBoxOverlap(rightPanel, board, `right panel and board at ${viewport.width}`);
    expectNoBoxOverlap(leftPanel, rightPanel, `side panels at ${viewport.width}`);
    await expectTextContained(page);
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
    await expect(page.locator('.board-overlay').getByText('Paused', { exact: true })).toBeVisible();
    await expectStableBox(page, board);

    await page.keyboard.press('KeyP');
    await page.keyboard.press('Space');
    await expect.poll(() => metricValue(page, 'score')).toBe(138);
    await expectStableBox(page, board);
    await expectTextContained(page);

    await page.goto('/?seed=blocked-spawn-demo');
    const readyBlockedBox = await boardBox(page);
    await page.keyboard.press('R');
    await expect(
      page.locator('.board-overlay').getByText('Game Over', { exact: true }),
    ).toBeVisible();
    await expectStableBox(page, readyBlockedBox);
    await expect(page.getByTestId('leaderboard')).toContainText('YOU');
    await expectStableBox(page, readyBlockedBox);
    await expectTextContained(page);
  }
});

test('layout collapses below 980px with board first and no overlapping panels', async ({
  page,
}) => {
  for (const viewport of collapsedViewports) {
    await page.setViewportSize(viewport);
    await page.goto('/?seed=line-clear-demo');

    const board = await boardBox(page);
    const leftPanel = await requiredBox(page.getByLabel('Stats and hold'), 'left panel');
    const rightPanel = await requiredBox(
      page.getByLabel('Next queue and leaderboard'),
      'right panel',
    );
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);

    expect(documentWidth).toBeLessThanOrEqual(viewport.width);
    expect(board.width).toBeGreaterThan(280);
    expect(board.width).toBeLessThanOrEqual(392);
    expect(board.y).toBeLessThan(leftPanel.y);
    expect(board.y).toBeLessThan(rightPanel.y);
    expectNoBoxOverlap(board, leftPanel, `collapsed board and left panel at ${viewport.width}`);
    expectNoBoxOverlap(board, rightPanel, `collapsed board and right panel at ${viewport.width}`);
    expectNoBoxOverlap(leftPanel, rightPanel, `collapsed side panels at ${viewport.width}`);
    await expectTextContained(page);
  }
});

test('side rails do not add an extra card frame around functional panels', async ({ page }) => {
  await page.goto('/');

  for (const label of ['Stats and hold', 'Next queue and leaderboard']) {
    const railChrome = await page.getByLabel(label).evaluate((element) => {
      const style = window.getComputedStyle(element as HTMLElement);

      return {
        backgroundColor: style.backgroundColor,
        borderTopWidth: style.borderTopWidth,
      };
    });

    expect(railChrome.borderTopWidth).toBe('0px');
    expect(railChrome.backgroundColor).toBe('rgba(0, 0, 0, 0)');
  }

  await expect(page.locator('.metric').first()).toHaveCSS('background-color', 'rgb(32, 42, 55)');
  await expect(page.getByTestId('hold-piece')).toHaveCSS('background-color', 'rgb(32, 42, 55)');
  await expect(page.getByTestId('next-queue')).toHaveCSS('background-color', 'rgb(32, 42, 55)');
  await expect(page.getByTestId('leaderboard')).toHaveCSS('background-color', 'rgb(32, 42, 55)');
});

test('interactive controls expose visible keyboard focus states', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');

  const audioToggle = page.getByTestId('audio-toggle');

  await expect(audioToggle).toBeFocused();
  await expectVisibleFocus(audioToggle);

  await gotoKeyboardReadyApp(page, '/?seed=blocked-spawn-demo');
  await page.keyboard.press('R');
  await expect(page.getByTestId('leaderboard-reset')).toBeEnabled();
  await page.getByTestId('leaderboard-reset').focus();
  await expectVisibleFocus(page.getByTestId('leaderboard-reset'));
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

test('production page does not request remote runtime assets or APIs', async ({
  page,
  baseURL,
}) => {
  const forbiddenRequests: RequestSnapshot[] = [];
  const observedRequests: RequestSnapshot[] = [];
  const appOrigin = new URL(baseURL!).origin;

  page.on('request', (request) => {
    const snapshot = snapshotRequest(request, appOrigin);

    if (snapshot === null) {
      return;
    }

    observedRequests.push(snapshot);

    if (snapshot.reason !== 'allowed') {
      forbiddenRequests.push(snapshot);
    }
  });

  await gotoKeyboardReadyApp(page, '/?seed=line-clear-demo');
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expectNoForbiddenRequestsAfterSettle(page, forbiddenRequests);

  await page.keyboard.press('R');
  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
  await page.keyboard.press('R');
  await expect(page.getByTestId('game-state')).toContainText(/playing/i);
  await page.keyboard.press('KeyP');
  await expect(page.getByTestId('game-state')).toContainText(/paused/i);
  await page.keyboard.press('KeyM');
  await expect(page.getByTestId('audio-status')).toContainText(/muted/i);
  await expect(page.getByTestId('game-state')).toContainText(/paused/i);
  await expectNoForbiddenRequestsAfterSettle(page, forbiddenRequests);

  await page.goto('/?seed=blocked-spawn-demo');
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('game-state')).toContainText(/ready/i);
  await waitForKeyboardReady(page);
  await page.keyboard.press('R');
  await expect(page.getByTestId('game-state')).toContainText(/game over/i);
  await expect(page.getByTestId('leaderboard')).toContainText('YOU');

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Clear local leaderboard');
    await dialog.accept();
  });
  await expect(page.getByTestId('leaderboard-reset')).toBeEnabled();
  await page.getByTestId('leaderboard-reset').click();
  await expect(page.getByTestId('leaderboard-entry')).toHaveCount(0);
  await expect(page.getByTestId('leaderboard')).toContainText('No scores yet');
  await expectNoForbiddenRequestsAfterSettle(page, forbiddenRequests);

  expect(
    observedRequests.some((request) => {
      const url = new URL(request.url);

      return (
        request.resourceType === 'document' && url.origin === appOrigin && url.pathname === '/'
      );
    }),
  ).toBe(true);
  expect(
    observedRequests.some((request) => {
      const url = new URL(request.url);

      return (
        request.resourceType === 'script' &&
        url.origin === appOrigin &&
        url.pathname.startsWith('/assets/')
      );
    }),
  ).toBe(true);
  expect(forbiddenRequests).toEqual([]);
});

async function gotoKeyboardReadyApp(page: Page, url: string): Promise<void> {
  await page.addInitScript(() => {
    const state = window as Window & { __tetrisKeyboardReady?: boolean };
    const addEventListener = window.addEventListener.bind(window);

    window.addEventListener = ((
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (type === 'keydown') {
        state.__tetrisKeyboardReady = true;
      }

      addEventListener(type, listener, options);
    }) as typeof window.addEventListener;
  });

  await page.goto(url);
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('game-state')).toContainText(/ready/i);
  await waitForKeyboardReady(page);
}

async function waitForKeyboardReady(page: Page): Promise<void> {
  await page.waitForFunction(
    () => (window as Window & { __tetrisKeyboardReady?: boolean }).__tetrisKeyboardReady === true,
  );
}

function snapshotRequest(request: Request, appOrigin: string): RequestSnapshot | null {
  const requestUrl = request.url();
  let url: URL;

  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  const method = request.method();
  const resourceType = request.resourceType();
  const baseSnapshot = {
    method,
    resourceType,
    url: requestUrl,
  };

  if (url.origin !== appOrigin) {
    return {
      ...baseSnapshot,
      reason: 'remote http(s) request',
    };
  }

  if (isAllowedProductionBundleRequest(url, method, resourceType)) {
    return {
      ...baseSnapshot,
      reason: 'allowed',
    };
  }

  return {
    ...baseSnapshot,
    reason: 'same-origin runtime/API/tracking request',
  };
}

function isAllowedProductionBundleRequest(url: URL, method: string, resourceType: string): boolean {
  if (method !== 'GET') {
    return false;
  }

  if (resourceType === 'document') {
    return url.pathname === '/' || url.pathname === '/index.html';
  }

  return (
    (resourceType === 'script' || resourceType === 'stylesheet') &&
    url.pathname.startsWith('/assets/')
  );
}

async function expectNoForbiddenRequestsAfterSettle(
  page: Page,
  forbiddenRequests: readonly RequestSnapshot[],
): Promise<void> {
  await page.waitForTimeout(350);
  expect(forbiddenRequests).toEqual([]);
}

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

async function requiredBox(locator: Locator, name: string): Promise<BoxSnapshot> {
  const box = await locator.boundingBox();

  if (box === null) {
    throw new Error(`${name} has no bounding box`);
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

function expectNoBoxOverlap(first: BoxSnapshot, second: BoxSnapshot, label: string): void {
  const overlaps =
    first.x < second.x + second.width - 1 &&
    first.x + first.width > second.x + 1 &&
    first.y < second.y + second.height - 1 &&
    first.y + first.height > second.y + 1;

  expect(overlaps, `${label} should not overlap`).toBe(false);
}

async function expectTextContained(page: Page): Promise<void> {
  const overflowing = await page
    .locator(
      [
        '.status-strip span',
        '.metric',
        '.metric strong',
        '.mini-panel',
        '.controls',
        '.leaderboard',
        '.leaderboard li',
        '.leaderboard li span',
        '.leaderboard li small',
        '.leaderboard li strong',
        '.section-heading',
        '.icon-button',
        'kbd',
        '.public-url',
        '.board-overlay',
      ].join(', '),
    )
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const node = element as HTMLElement;
          const text = node.innerText.trim();

          return {
            className: node.className,
            clientWidth: node.clientWidth,
            scrollWidth: node.scrollWidth,
            text: text.length > 80 ? `${text.slice(0, 80)}...` : text,
          };
        })
        .filter((snapshot) => snapshot.text && snapshot.scrollWidth > snapshot.clientWidth + 1),
    );

  expect(overflowing).toEqual([]);
}

async function expectVisibleFocus(locator: Locator): Promise<void> {
  const focusStyle = await locator.evaluate((element) => {
    const style = window.getComputedStyle(element as HTMLElement);

    return {
      boxShadow: style.boxShadow,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
    };
  });

  expect(focusStyle.boxShadow).not.toBe('none');
  expect(focusStyle.outlineStyle).not.toBe('none');
  expect(focusStyle.outlineWidth).toBeGreaterThanOrEqual(2);
}
