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

test('diagnose real update via sys.sceneUpdate', async ({ page }) => {
  page.on('console', (msg: any) => {
    const t = msg.text();
    if (t.startsWith('DIAG-') || msg.type() === 'error') console.log(t);
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startNewNight(page);

  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.mouse.click(box.x + 100, box.y + 100);

  await page.evaluate(() => {
    const g = (window as any).__TEST_GAME__;
    const s = g.scene.getScene('NightScene');
    const sys = s.sys;
    const orig = sys.sceneUpdate;
    let n = 0;
    let sumD = 0;
    let minD = 1e9, maxD = 0;
    const t0 = performance.now();
    let lastPos: { x: number; y: number } | null = null;
    const samples: any[] = [];
    sys.sceneUpdate = function (time: number, delta: number) {
      // 'this' is the scene (sys.sceneUpdate.call(this.scene, ...))
      n++;
      sumD += delta;
      if (delta < minD) minD = delta;
      if (delta > maxD) maxD = delta;
      if (n % 60 === 0 && this.boat) {
        const pos = { x: this.boat.x, y: this.boat.y };
        let move = 0;
        if (lastPos) move = Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y);
        samples.push({ n, delta: delta.toFixed(1), boatSpeed: this.boatSpeed, moving: this.moving, move: move.toFixed(3), x: pos.x.toFixed(1), y: pos.y.toFixed(1) });
        lastPos = pos;
      }
      orig.call(this, time, delta);
    };
    setTimeout(() => {
      console.log(`DIAG-UPDATE n=${n} sumDeltaMs=${sumD.toFixed(0)} realElapsedMs=${(performance.now() - t0).toFixed(0)} minD=${minD.toFixed(1)} maxD=${maxD.toFixed(1)}`);
      console.log(`DIAG-SAMPLES ${JSON.stringify(samples)}`);
    }, 3000);
  });

  await page.waitForTimeout(3500);
});
