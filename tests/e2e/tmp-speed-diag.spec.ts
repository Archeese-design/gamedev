import { test, expect } from '@playwright/test';

const W = 1280;
const H = 720;
const MENU_NEW_GAME = { x: 0.5, y: 410 / H };
const VILLAGE_SET_SAIL = { x: 1100 / W, y: 640 / H };
const DEEP_SEA = { x: 100 / W, y: 100 / H };

async function clickCanvas(page: any, pos: { x: number; y: number }): Promise<void> {
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas has no bounding box');
  await page.mouse.click(box.x + pos.x * box.width, box.y + pos.y * box.height);
}

async function waitForScene(page: any, key: string, timeout = 10000): Promise<void> {
  await page.waitForFunction(
    (k: string) => {
      const g = (window as any).__TEST_GAME__;
      return !!g?.scene?.isActive(k);
    },
    key,
    { polling: 100, timeout }
  );
}

async function goToVillage(page: any): Promise<void> {
  await waitForScene(page, 'MenuScene');
  await clickCanvas(page, MENU_NEW_GAME);
  await waitForScene(page, 'VillageScene');
}

async function startNewNight(page: any): Promise<void> {
  await goToVillage(page);
  await clickCanvas(page, VILLAGE_SET_SAIL);
  await waitForScene(page, 'NightScene');
}

test('diagnose boat speed', async ({ page }) => {
  page.on('console', (msg: any) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log('PAGE-CONSOLE:', msg.text());
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startNewNight(page);

  const base = await page.evaluate(() => {
    const s = (window as any).__TEST_GAME__.scene.getScene('NightScene');
    return { boatSpeed: s.boatSpeed, turnRate: s.turnRate, lanternTimeLeftMs: s.lanternTimeLeftMs, isDead: s.isDead };
  });
  console.log('BASE', JSON.stringify(base));

  await clickCanvas(page, DEEP_SEA);
  await page.waitForTimeout(1000);

  const p1 = await page.evaluate(() => {
    const s = (window as any).__TEST_GAME__.scene.getScene('NightScene');
    return { x: s.boat.x, y: s.boat.y, moving: s.moving, targetX: s.targetX, targetY: s.targetY };
  });
  console.log('P1', JSON.stringify(p1));
  await page.waitForTimeout(1000);
  const p2 = await page.evaluate(() => {
    const s = (window as any).__TEST_GAME__.scene.getScene('NightScene');
    return { x: s.boat.x, y: s.boat.y, moving: s.moving };
  });
  console.log('P2', JSON.stringify(p2));
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  console.log('OBSERVED PX/S', dist);
});
