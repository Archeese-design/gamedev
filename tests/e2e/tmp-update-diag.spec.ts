import { test } from '@playwright/test';

const W = 1280;
const H = 720;
const MENU_NEW_GAME = { x: 0.5, y: 410 / H };
const VILLAGE_SET_SAIL = { x: 1100 / W, y: 640 / H };

async function clickCanvas(page: any, pos: { x: number; y: number }): Promise<void> {
  const canvas = page.locator('canvas');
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

test('diagnose update loop', async ({ page }) => {
  page.on('console', (msg: any) => {
    const t = msg.text();
    if (t.startsWith('DIAG-') || t.startsWith('PAGE-ERROR') || msg.type() === 'error') console.log(t);
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startNewNight(page);

  await page.evaluate(() => {
    const g = (window as any).__TEST_GAME__;
    const s = g.scene.getScene('NightScene');
    const orig = s.update.bind(s);
    let n = 0;
    let sum = 0;
    let min = 1e9, max = 0;
    const t0 = performance.now();
    s.update = (t: number, d: number) => {
      n++;
      sum += d;
      if (d < min) min = d;
      if (d > max) max = d;
      orig(t, d);
    };
    setTimeout(() => {
      const now = performance.now();
      console.log(`DIAG-UPDATE n=${n} realElapsedMs=${(now - t0).toFixed(0)} sumDeltaMs=${sum.toFixed(0)} min=${min.toFixed(1)} max=${max.toFixed(1)}`);
    }, 4000);
  });

  await page.waitForTimeout(5000);
});
