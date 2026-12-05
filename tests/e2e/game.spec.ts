import { test, expect } from '@playwright/test';

const CANVAS = 'canvas';

// Game resolution is 1280x720, but the canvas element may be CSS-scaled
// (letterboxed) by Phaser's FIT scale manager depending on the viewport.
// Click positions are fractions of the canvas element's bounding box (0..1);
// Phaser maps CSS clicks into game space automatically, so fractions stay
// correct under any scaling.
const MENU_NEW_GAME = { x: 0.5, y: 410 / 720 };        // 'Новая игра' (fresh menu)
const MENU_JOURNAL = { x: 0.5, y: 550 / 720 };         // 'Журнал записок' (fresh menu)
const MENU_JOURNAL_BACK = { x: 0.5, y: 650 / 720 };    // 'НАЗАД' in JournalScene
const VILLAGE_SET_SAIL = { x: 1100 / 1280, y: 640 / 720 }; // 'В МОРЕ' button, bottom right
const NIGHT_DOCK_ZONE = { x: 0.5, y: 290 / 720 };      // 'ВЕРНУТЬСЯ В ДЕРЕВНЮ' zone above the dock

async function clickCanvas(page: import('@playwright/test').Page, pos: { x: number; y: number }): Promise<void> {
  const canvas = page.locator(CANVAS).first();
  await canvas.waitFor({ state: 'visible' });
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error('canvas bounding box not available');
  }
  await canvas.click({
    position: { x: box.width * pos.x, y: box.height * pos.y }
  });
}

async function waitForScene(page: import('@playwright/test').Page, key: string): Promise<void> {
  // Wait for the game to be exposed, then for the target scene to become active.
  // Phaser scene activation can take a frame or two under load, so allow a
  // generous window instead of failing on the first poll.
  await page.waitForFunction(
    (k) => {
      const g = (window as any).__TEST_GAME__;
      return Boolean(g && g.scene.isActive(k));
    },
    key,
    { polling: 50, timeout: 25000 }
  );
}

async function getSaveState(page: import('@playwright/test').Page): Promise<string | null> {
  return page.evaluate(() => localStorage.getItem('lantern_fishing_save_v1'));
}

test.describe('Пока горит фонарь', () => {
  let consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // Fresh origin storage for every test so the menu always shows the
    // first-run layout ('Новая игра' at 640,410 / 'Журнал' at 640,480)
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test.afterEach(async ({ page }) => {
    const realErrors = consoleErrors.filter(
      (e) => /error|failed|uncaught/i.test(e) && !/extension/i.test(e)
    );
    if (realErrors.length) {
      // eslint-disable-next-line no-console
      console.log(`Console errors/warnings in ${page.url()}:`, realErrors);
    }
    expect(realErrors).toEqual([]);
  });

  test('boots and shows the main menu', async ({ page }) => {
    await expect(page.locator(CANVAS).first()).toBeVisible();
    await expect(page).toHaveTitle('Пока горит фонарь');
    await waitForScene(page, 'MenuScene');
    expect(await getSaveState(page)).toBeNull();
  });

  test('starts a new game and reaches the village', async ({ page }) => {
    await waitForScene(page, 'MenuScene');
    await clickCanvas(page, MENU_NEW_GAME);
    await waitForScene(page, 'VillageScene');
    expect(await getSaveState(page)).not.toBeNull();
  });

  test('can set sail to night and return to the dock', async ({ page }) => {
    await waitForScene(page, 'MenuScene');
    await clickCanvas(page, MENU_NEW_GAME);
    await waitForScene(page, 'VillageScene');

    await clickCanvas(page, VILLAGE_SET_SAIL);
    await waitForScene(page, 'NightScene');

    await clickCanvas(page, NIGHT_DOCK_ZONE);
    await waitForScene(page, 'VillageScene');
  });

  test('opens the journal from the menu and returns', async ({ page }) => {
    await waitForScene(page, 'MenuScene');
    await clickCanvas(page, MENU_JOURNAL);
    await waitForScene(page, 'JournalScene');

    await clickCanvas(page, MENU_JOURNAL_BACK);
    await waitForScene(page, 'MenuScene');
  });

  test('save persists across page reload', async ({ page }) => {
    await waitForScene(page, 'MenuScene');
    await clickCanvas(page, MENU_NEW_GAME);
    await waitForScene(page, 'VillageScene');
    expect(await getSaveState(page)).not.toBeNull();

    await page.reload();
    await waitForScene(page, 'MenuScene');
    expect(await getSaveState(page)).not.toBeNull();
    // With an existing save, 'Продолжить' is the first button (640, 410)
    await clickCanvas(page, MENU_NEW_GAME);
    await waitForScene(page, 'VillageScene');
  });
});
