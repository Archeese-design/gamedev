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

test('diagnose note_3 flow', async ({ page }) => {
  page.on('console', (msg: any) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log('PAGE-CONSOLE:', msg.text());
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await startNewNight(page);
  await clickCanvas(page, DEEP_SEA);
  await page.waitForTimeout(8000);
  const info = await page.evaluate(() => {
    const g = (window as any).__TEST_GAME__;
    const s = g?.scene?.getScene('NightScene');
    const dist = s.boat ? Math.hypot(s.boat.x - s.dockX, s.boat.y - s.dockY) : null;
    return {
      boat: { x: s.boat?.x, y: s.boat?.y },
      target: { x: s.targetX, y: s.targetY },
      moving: s.moving,
      dock: { x: s.dockX, y: s.dockY },
      dist,
      zoneKey: dist != null ? (dist > 720 ? 'fog' : dist > 560 ? 'deep' : 'shallow') : null,
      previousZone: s.previousZone,
      currentZone: s.playerState?.currentZone,
      notes: s.playerState?.notes?.discoveredNotes,
      lsKeys: Object.keys(localStorage),
      lsV1: localStorage.getItem('lantern_fishing_save_v1'),
      lsOld: localStorage.getItem('lantern_fishing_save'),
      spots: s.getFishingSpotPositionsForTest?.().map((p: any) => ({ x: p.x, y: p.y, zone: p.zone, d: Math.round(Math.hypot(p.x - s.dockX, p.y - s.dockY)) })),
    };
  });
  console.log('DIAG-RESULT', JSON.stringify(info, null, 2));
});
