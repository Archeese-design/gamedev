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

test('diagnose update loop internals', async ({ page }) => {
  page.on('console', (msg: any) => {
    const t = msg.text();
    if (t.startsWith('DIAG-') || msg.type() === 'error') console.log(t);
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startNewNight(page);

  // click deep target to start movement
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.mouse.click(box.x + 100, box.y + 100);

  await page.evaluate(() => {
    const g = (window as any).__TEST_GAME__;
    const s = g.scene.getScene('NightScene');
    const orig = s.update.bind(s);
    let n = 0;
    let sumD = 0;
    const t0 = performance.now();
    let lastPos: { x: number; y: number } | null = null;
    const samples: any[] = [];
    s.update = (t: number, d: number) => {
      n++;
      sumD += d;
      if (n % 30 === 0 && s.boat) {
        const pos = { x: s.boat.x, y: s.boat.y };
        let move = 0;
        if (lastPos) move = Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
        samples.push({
          n,
          d: d.toFixed(1),
          boatSpeed: s.boatSpeed,
          moving: s.moving,
          move: move.toFixed(3),
          x: pos.x.toFixed(1),
          y: pos.y.toFixed(1),
          lantern: s.lanternTimeLeftMs?.toFixed(0),
        });
        lastPos = pos;
      }
      orig(t, d);
    };
    setTimeout(() => {
      console.log(`DIAG-UPDATE n=${n} sumDeltaMs=${sumD.toFixed(0)} realElapsedMs=${(performance.now() - t0).toFixed(0)}`);
      console.log(`DIAG-SAMPLES ${JSON.stringify(samples)}`);
    }, 3000);
  });

  await page.waitForTimeout(3500);
});
