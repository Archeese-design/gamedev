// NightScene - night phase: sea, boat movement, lantern timer, fishing minigame, return/death
import { Scene } from 'phaser';
import { FISH_CONFIG, UPGRADE_CONFIG, LANTERN_CONFIG, NOTES, type FishConfigId, type UpgradeConfigId } from '@config/constants';
import {
  addFishToHold,
  loseCargo,
  checkAndDiscoverNotes,
  checkNoteDiscovery,
  getLanternRadiusPx,
  updateQuestsOnCatch,
  type PlayerState,
  savePlayerState,
} from '@core/player';

interface NightSceneData {
  playerState: PlayerState;
  equippedTackle: { hook?: UpgradeConfigId; line?: UpgradeConfigId; bait?: UpgradeConfigId };
}

interface NightCatch {
  fishId: FishConfigId;
  quality: number;
}

export class NightScene extends Scene {
  private playerState!: PlayerState;

  // Tackle modifiers for this night
  private zoneSizeBonus = 0;
  private pointerSpeedReduction = 0;
  private rareFishChanceBonus = 0;

  // Lantern
  private lanternDurationMs = 4 * 60 * 1000;
  private lanternTimeLeftMs = 0;

  // Boat
  private boat!: Phaser.GameObjects.Sprite;
  private boatAngle = 0;
  private boatSpeed = 180;
  private turnRate = 3.5;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private moving = false;

  // Dock / return point (center of screen)
  private dockX = 640;
  private dockY = 360;

  // Fishing spots
  private fishingSpots: Phaser.GameObjects.Container[] = [];

  // Catch minigame
  private isFishing = false;
  private catchContainer!: Phaser.GameObjects.Container;
  private catchBarBg!: Phaser.GameObjects.Rectangle;
  private catchGreenZone!: Phaser.GameObjects.Rectangle;
  private catchPointer!: Phaser.GameObjects.Graphics;
  private catchProgressBar!: Phaser.GameObjects.Rectangle;
  private catchProgressBarBg!: Phaser.GameObjects.Rectangle;
  private pointerX = 0;
  private pointerDir = 1;
  private pointerSpeed = 140;
  private catchProgress = 0;
  private successes = 0;
  private successesNeeded = 3;
  private misses = 0;
  private maxMisses = 5;
  private currentFish: FishConfigId | null = null;
  private currentFishQuality = 1;
  private freezeUntil = 0;

  // Night catch collected this trip
  private nightCatch: NightCatch[] = [];

  // UI
  private lanternText!: Phaser.GameObjects.Text;
  private zoneText!: Phaser.GameObjects.Text;
  private holdText!: Phaser.GameObjects.Text;
  private timerBar!: Phaser.GameObjects.Rectangle;
  private timerBarBg!: Phaser.GameObjects.Rectangle;
  private lightOverlay!: Phaser.GameObjects.Rectangle;
  private fogOverlay!: Phaser.GameObjects.Graphics;
  private boatLightGlow!: Phaser.GameObjects.Graphics;
  private lightPipeline: any;
  private fogPipeline: any;

  // State
  private isDead = false;
  private gameEnded = false;

  // Zone tracking for note discovery (zone_enter trigger). Lowercase zone keys.
  private previousZone: 'shallow' | 'deep' | 'fog' | null = null;

  constructor() {
    super({ key: 'NightScene' });
  }

  init(data: NightSceneData): void {
    this.playerState = data?.playerState || { ...this.registry.get('playerState') } as PlayerState;

    // Apply equipped tackle modifiers for this night
    const tackle = data?.equippedTackle || {};
    this.zoneSizeBonus = 0;
    this.pointerSpeedReduction = 0;
    this.rareFishChanceBonus = 0;

    if (tackle.hook) {
      const up = UPGRADE_CONFIG[tackle.hook];
      if (up && up.effect && 'zoneSizeBonus' in up.effect) {
        this.zoneSizeBonus = (up.effect as { zoneSizeBonus?: number }).zoneSizeBonus || 0;
      }
    }
    if (tackle.line) {
      const up = UPGRADE_CONFIG[tackle.line];
      if (up && up.effect && 'pointerSpeedReduction' in up.effect) {
        this.pointerSpeedReduction = (up.effect as { pointerSpeedReduction?: number }).pointerSpeedReduction || 0;
      }
    }
    if (tackle.bait) {
      const up = UPGRADE_CONFIG[tackle.bait];
      if (up && up.effect && 'rareFishChanceBonus' in up.effect) {
        this.rareFishChanceBonus = (up.effect as { rareFishChanceBonus?: number }).rareFishChanceBonus || 0;
      }
    }
  }

  create(): void {
    // Lantern duration from base config + lantern upgrades
    this.lanternDurationMs = LANTERN_CONFIG.BASE_DURATION_MIN * 1000;
    const upgrades = this.playerState.economy.upgrades;
    if (upgrades.lantern > 0) {
      const up = UPGRADE_CONFIG[`lantern_${upgrades.lantern}` as keyof typeof UPGRADE_CONFIG];
      if (up && up.effect && 'lanternDurationBonus' in up.effect) {
        this.lanternDurationMs += (up.effect as { lanternDurationBonus?: number }).lanternDurationBonus || 0;
      }
    }

    this.lanternTimeLeftMs = this.lanternDurationMs;

    this.boatSpeed = 180;
    if (upgrades.engine > 0) {
      const up = UPGRADE_CONFIG[`engine_${upgrades.engine}` as keyof typeof UPGRADE_CONFIG];
      if (up && up.effect && 'speed' in up.effect) {
        this.boatSpeed = Math.max(this.boatSpeed, (up.effect as { speed?: number }).speed || this.boatSpeed);
      }
    }

    this.createSea();
    this.createDock();
    this.createZones();
    this.createFishingSpots();
    this.createBoat();
    this.createHUD();
    this.createLightAndFog();
    this.createCatchMinigame();

    // Input: click sea to move boat
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isDead || this.gameEnded || this.isFishing) return;
      // Ignore clicks on interactive UI/spots (handled by their own listeners)
      this.setBoatTarget(pointer.x, pointer.y);
    });

    // Keyboard: ESC to open return prompt when near dock
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.isDead || this.gameEnded || this.isFishing) return;
      this.tryReturnToVillage();
    });

    this.time.now;

    // Boat starts at the dock (shallow zone)
    this.previousZone = 'shallow';
  }

  update(_time: number, delta: number): void {
    if (this.gameEnded) return;

    // Lantern timer keeps ticking (even during fishing)
    if (!this.isDead) {
      this.lanternTimeLeftMs -= delta;
      if (this.lanternTimeLeftMs <= 0) {
        this.lanternTimeLeftMs = 0;
        this.die();
        return;
      }
      this.updateLanternHUD();
      this.updateLightAndFog();
    }

    // Catch minigame pointer animation
    if (this.isFishing) {
      this.animatePointer(delta);
    }

    // Boat movement
    if (this.moving && this.targetX !== null && this.targetY !== null) {
      const dx = this.targetX - this.boat.x;
      const dy = this.targetY - this.boat.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        this.moving = false;
        this.targetX = null;
        this.targetY = null;
      } else {
        const desiredAngle = Math.atan2(dy, dx);
        this.boatAngle = Phaser.Math.Angle.RotateTo(
          this.boatAngle, desiredAngle, this.turnRate * (delta / 1000)
        );
        this.boat.setRotation(this.boatAngle);
        const step = this.boatSpeed * (delta / 1000);
        this.boat.x += Math.cos(this.boatAngle) * step;
        this.boat.y += Math.sin(this.boatAngle) * step;
        this.boat.setPosition(this.boat.x, this.boat.y);

        // Keep boat inside screen
        this.boat.x = Phaser.Math.Clamp(this.boat.x, 30, this.scale.width - 30);
        this.boat.y = Phaser.Math.Clamp(this.boat.y, 30, this.scale.height - 30);
      }
    }

    // Zone / fog by distance from dock
    const distFromDock = Math.hypot(this.boat.x - this.dockX, this.boat.y - this.dockY);
    this.updateZoneText(distFromDock);

    // Track zone entry for note discovery (zone_enter trigger, lowercase zone keys)
    const zoneKey = this.zoneKeyFromDist(distFromDock);
    if (this.previousZone !== null && zoneKey !== this.previousZone) {
      const newlyDiscovered = checkNoteDiscovery(this.playerState, { type: 'zone_enter', zone: zoneKey });
      this.playerState = checkAndDiscoverNotes(this.playerState, { type: 'zone_enter', zone: zoneKey });
      this.playerState.currentZone = zoneKey;
      savePlayerState(this.playerState);
      this.showNoteDiscoveryFeedback(newlyDiscovered, this.boat.x, this.boat.y - 30);
    }
    this.previousZone = zoneKey;
  }

  /* ------------------------------------------------------------------ */
  /* World setup                                                        */
  /* ------------------------------------------------------------------ */

  private createSea(): void {
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x05080c).setOrigin(0).setDepth(0);

    // Depth rings (visual zones)
    const rings = [
      { r: 300, color: 0x0a141c, alpha: 0.35 },
      { r: 560, color: 0x070e14, alpha: 0.5 },
      { r: 820, color: 0x04080c, alpha: 0.65 }
    ];
    for (const ring of rings) {
      const g = this.add.graphics().setDepth(1);
      g.fillStyle(ring.color, ring.alpha);
      g.fillCircle(this.dockX, this.dockY, ring.r);
    }

    // Subtle water noise
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * this.scale.width;
      const y = Math.random() * this.scale.height;
      const r = 40 + Math.random() * 60;
      const g = this.add.graphics().setDepth(0);
      g.lineStyle(1, 0x1a3a50, 0.15);
      g.strokeCircle(x, y, r);
      g.setAlpha(0.5);
    }

    // Dock at center
    const dock = this.add.graphics().setDepth(4);
    dock.fillStyle(0x2d2d3a, 1);
    dock.fillRect(this.dockX - 110, this.dockY - 34, 220, 68);
    dock.fillStyle(0x3d3d4a, 1);
    dock.fillRect(this.dockX - 100, this.dockY - 24, 200, 48);
    // Dock lantern
    dock.fillStyle(0x1a1a2a);
    dock.fillRect(this.dockX - 4, this.dockY - 70, 8, 40);
    dock.fillStyle(0xFFD700);
    dock.fillCircle(this.dockX, this.dockY - 80, 9);
    dock.fillStyle(0xFFF8DC);
    dock.fillCircle(this.dockX, this.dockY - 80, 4);

    const dockLabel = this.add.text(this.dockX, this.dockY - 100, 'ПРИСТАНЬ', {
      fontFamily: 'Georgia, serif', fontSize: '14px', color: '#FFD700'
    }).setOrigin(0.5).setDepth(6);
  }

  private createDock(): void {
    // Interactive return area above the dock graphic
    const zone = this.add.zone(this.dockX, this.dockY - 70, 160, 140).setDepth(5);
    zone.setInteractive(new Phaser.Geom.Rectangle(-80, -70, 160, 140), Phaser.Geom.Rectangle.Contains);
    zone.on('pointerdown', () => {
      if (this.isDead || this.gameEnded || this.isFishing) return;
      this.tryReturnToVillage();
    });
    zone.on('pointerover', () => {
      this.returnHint?.setVisible(true);
    });
    zone.on('pointerout', () => {
      this.returnHint?.setVisible(false);
    });

    this.returnHint = this.add.text(this.dockX, this.dockY - 125, 'ВЕРНУТЬСЯ В ДЕРЕВНЮ', {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#FFD700', backgroundColor: '#1a1a2a', padding: { x: 8, y: 4 }
    }).setOrigin(0.5).setDepth(6).setVisible(false);
  }

  private returnHint!: Phaser.GameObjects.Text;

  private createZones(): void {
    // Zone label containers (small text at ring edges)
    const zoneInfos = [
      { r: 150, label: 'Мелководье', color: '#88aa88' },
      { r: 430, label: 'Большая вода', color: '#6688aa' },
      { r: 690, label: 'Туман', color: '#444466' }
    ];
    for (const zi of zoneInfos) {
      const angle = (Math.PI / 4) * zoneInfos.indexOf(zi);
      const x = this.dockX + Math.cos(angle) * zi.r;
      const y = this.dockY + Math.sin(angle) * zi.r;
      this.add.text(x, y, zi.label, {
        fontFamily: 'Georgia, serif', fontSize: '13px', color: zi.color
      }).setOrigin(0.5).setDepth(3).setAlpha(0.6);
    }
  }

  private createFishingSpots(): void {
    const spotSpecs = [
      // shallow
      { pool: ['small_fish', 'crab', 'shrimp'] as FishConfigId[], zone: 'shallow', minR: 80, maxR: 280, count: 5 },
      { pool: ['medium_fish', 'large_fish', 'eel', 'squid'] as FishConfigId[], zone: 'deep', minR: 320, maxR: 540, count: 5 },
      { pool: ['ancient_fish', 'abyssal_fish', 'lost_artifact'] as FishConfigId[], zone: 'fog', minR: 600, maxR: 800, count: 2 }
    ];

    for (const spec of spotSpecs) {
      const unlocked = spec.zone === 'shallow' ||
        (spec.zone === 'deep' && this.playerState.boatLevel >= 1) ||
        (spec.zone === 'fog' && this.playerState.boatLevel >= 2);

      for (let i = 0; i < spec.count; i++) {
        const pos = this.randomPosInZone(spec.minR, spec.maxR);
        const spot = this.createFishingSpot(pos.x, pos.y, spec.pool, spec.zone, unlocked);
        this.fishingSpots.push(spot);
      }
    }
  }

  private randomPosInZone(minR: number, maxR: number): { x: number; y: number } {
    let x = 0, y = 0;
    for (let attempt = 0; attempt < 50; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const r = minR + Math.random() * (maxR - minR);
      x = this.dockX + Math.cos(angle) * r;
      y = this.dockY + Math.sin(angle) * r;
      if (x >= 50 && x <= this.scale.width - 50 && y >= 50 && y <= this.scale.height - 50) break;
    }
    return { x, y };
  }

  private createFishingSpot(
    x: number, y: number,
    pool: FishConfigId[], zone: string, unlocked: boolean
  ): Phaser.GameObjects.Container {
    const container = this.add.container(x, y).setDepth(2);
    const r = 22;

    const glow = this.add.circle(0, 0, r + 6, 0x4a6a8a, 0).setDepth(1);
    container.add(glow);

    const ring = this.add.circle(0, 0, r, unlocked ? 0x00ff88 : 0x555555, 0.35).setDepth(2);
    container.add(ring);

    const dot = this.add.circle(0, 0, r * 0.5, unlocked ? 0x00ff88 : 0x777777).setDepth(3);
    container.add(dot);

    const label = this.add.text(0, r + 16, zone === 'fog' ? 'Туман' : zone === 'deep' ? 'Большая вода' : 'Мелководье', {
      fontFamily: 'Georgia, serif', fontSize: '11px', color: unlocked ? '#e8e8e0' : '#555555'
    }).setOrigin(0.5).setDepth(4);
    container.add(label);

    container.setSize(r * 2 + 4, r * 2 + 4);
    container.setInteractive(new Phaser.Geom.Circle(0, 0, r + 10), Phaser.Geom.Circle.Contains);

    const pulse = () => {
      if (!unlocked) return;
      this.tweens.add({
        targets: glow, alpha: { from: 0.0, to: 0.35 }, duration: 1500, yoyo: true, repeat: -1
      });
    };
    pulse();

    container.on('pointerover', () => {
      ring.setFillStyle(unlocked ? 0x00ff88 : 0x555555, 0.6);
      dot.setScale(1.2);
    });
    container.on('pointerout', () => {
      ring.setFillStyle(unlocked ? 0x00ff88 : 0x555555, 0.35);
      dot.setScale(1);
    });
    container.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isDead || this.gameEnded || this.isFishing) return;
      pointer.event.stopPropagation();
      if (!unlocked) {
        this.showFloatingText('Корпус не выдержит тумана', x, y - 40, 0xff3344);
        return;
      }
      const dist = Math.hypot(this.boat.x - x, this.boat.y - y);
      if (dist < 110) {
        this.startFishing(pool);
      } else {
        this.setBoatTarget(x, y);
        (this as any)._spotToFish = { pool, container };
      }
    });

    (container as any).zone = zone;
    (container as any).unlocked = unlocked === true;
    return container;
  }

  /** Точки ловли для E2E-тестов: позиции, зоны, доступность. Без побочных эффектов. */
  public getFishingSpotPositionsForTest(): {
    x: number;
    y: number;
    zone: string;
    unlocked: boolean;
    distFromBoat: number;
  }[] {
    return this.fishingSpots.map((s) => ({
      x: s.x,
      y: s.y,
      zone: (s as any).zone ?? '',
      unlocked: (s as any).unlocked === true,
      distFromBoat: Math.hypot(s.x - this.boat.x, s.y - this.boat.y),
    }));
  }

  /* ------------------------------------------------------------------ */
  /* Boat                                                               */
  /* ------------------------------------------------------------------ */

  private createBoat(): void {
    const level = Math.min(2, this.playerState.boatLevel);
    const texture = level === 0 ? 'boat' : level === 1 ? 'boat_level1' : 'boat_level2';
    this.boat = this.add.sprite(this.dockX, this.dockY, texture).setDepth(5);
    this.boat.setOrigin(0.5, 0.5);
    this.boatAngle = -Math.PI / 2;
    this.boat.setRotation(this.boatAngle);

    // Wake particles
    const wake = this.add.particles(0, 0, 'particle_ripple', {
      x: 0, y: 0, speed: { min: 10, max: 30 }, lifespan: 400,
      scale: { start: 0.4, end: 0 }, alpha: { start: 0.4, end: 0 },
      frequency: 100, blendMode: 'SCREEN'
    });
    wake.stop();
    this.boat.on('update', () => {});
    // Simple wake trail via event
    this.time.addEvent({ delay: 120, callback: () => {
      if (!this.boat || this.boat.active === false) return;
      const px = this.boat.x - Math.cos(this.boatAngle) * 14;
      const py = this.boat.y - Math.sin(this.boatAngle) * 14;
      const p = this.add.particles(px, py, 'particle_ripple', {
        speed: { min: 5, max: 20 }, lifespan: 500,
        scale: { start: 0.3, end: 0 }, alpha: { start: 0.3, end: 0 },
        quantity: 1, blendMode: 'SCREEN'
      });
      this.time.delayedCall(600, () => p.destroy());
    }, loop: true });
  }

  private setBoatTarget(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
    this.moving = true;
  }

  /* ------------------------------------------------------------------ */
  /* Fishing minigame                                                   */
  /* ------------------------------------------------------------------ */

  private createCatchMinigame(): void {
    this.catchContainer = this.add.container(this.scale.width / 2, this.scale.height / 2).setDepth(25);
    this.catchContainer.setVisible(false);

    const panel = this.add.rectangle(0, 0, 420, 300, 0x1a1a2a, 0.95);
    panel.setStrokeStyle(2, 0x3a3a4a);
    this.catchContainer.add(panel);

    const title = this.add.text(0, -110, 'ВЫВАЖИВАНИЕ', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#FFD700'
    }).setOrigin(0.5).setDepth(26);
    this.catchContainer.add(title);

    this.fishNameText = this.add.text(0, -82, '', {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#e8e8e0'
    }).setOrigin(0.5).setDepth(26);
    this.catchContainer.add(this.fishNameText);

    // Bar background
    this.catchBarBg = this.add.rectangle(0, 0, 300, 30, 0x0a0a12).setDepth(26);
    this.catchBarBg.setStrokeStyle(1, 0x3a3a4a);
    this.catchContainer.add(this.catchBarBg);

    // Green zone
    this.catchGreenZone = this.add.rectangle(0, 0, 100, 34, 0x00ff88, 0.5).setDepth(26);
    this.catchContainer.add(this.catchGreenZone);

    // Pointer
    this.catchPointer = this.add.graphics().setDepth(27);
    this.catchContainer.add(this.catchPointer);

    // Progress bar
    this.catchProgressBarBg = this.add.rectangle(0, 55, 300, 14, 0x0a0a12).setDepth(26);
    this.catchProgressBarBg.setStrokeStyle(1, 0x3a3a4a);
    this.catchContainer.add(this.catchProgressBarBg);

    this.catchProgressBar = this.add.rectangle(-148, 55, 0, 14, 0x00ff88).setOrigin(0, 0.5).setDepth(26);
    this.catchContainer.add(this.catchProgressBar);

    const hint = this.add.text(0, 90, 'Кликните, когда указатель в зелёной зоне', {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#8a8a9a'
    }).setOrigin(0.5).setDepth(26);
    this.catchContainer.add(hint);

    this.attemptText = this.add.text(0, 115, `Попытки: 0 / 6`, {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#e8e8e0'
    }).setOrigin(0.5).setDepth(26);
    this.catchContainer.add(this.attemptText);
  }

  private fishNameText!: Phaser.GameObjects.Text;
  private attemptText!: Phaser.GameObjects.Text;

  private startFishing(pool: FishConfigId[]): void {
    this.isFishing = true;
    this.moving = false;
    this.targetX = null; this.targetY = null;

    // Select fish (weighted by inverse difficulty, bait bonus for rare fish)
    const weights = pool.map(id => {
      let w = (1 - FISH_CONFIG[id].difficulty) * 1000;
      if (this.rareFishChanceBonus > 0 && FISH_CONFIG[id].difficulty > 0.85) {
        w *= (1 + this.rareFishChanceBonus);
      }
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    let selected = pool[pool.length - 1] ?? 'small_fish';
    for (let i = 0; i < pool.length; i++) {
      const w = weights[i];
      if (w === undefined) continue;
      roll -= w;
      if (roll <= 0) {
        const pick = pool[i];
        if (pick !== undefined) {
          selected = pick;
        }
        break;
      }
    }
    this.currentFish = selected;
    this.currentFishQuality = 0.75 + Math.random() * 0.5;

    const fish = FISH_CONFIG[selected];
    const difficulty = fish.difficulty;

    // Minigame setup
    this.successes = 0;
    this.misses = 0;
    this.catchProgress = 0;
    this.successesNeeded = 3;
    this.maxMisses = 5;
    this.pointerSpeed = 140 * (1 + difficulty * 1.2) * (1 - this.pointerSpeedReduction);

    this.fishNameText.setText(fish.name);
    this.attemptText.setText(`Попытки: 0 / 6`);

    this.repositionGreenZone(difficulty);
    this.updateCatchPointerGraphics();

    this.catchContainer.setVisible(true);
    this.catchContainer.setPosition(this.scale.width / 2, this.scale.height / 2);
    this.time.delayedCall(100, () => {
      this.catchContainer.setInteractive(new Phaser.Geom.Rectangle(-2000, -2000, 4000, 4000), Phaser.Geom.Rectangle.Contains);
      this.catchContainer.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        this.catchAttempt();
      });
    });
  }

  private repositionGreenZone(difficulty: number): void {
    const barWidth = 300;
    const baseWidth = 70 + (1 - difficulty) * 110; // 70..180
    const width = Math.min(barWidth - 20, baseWidth * (1 + this.zoneSizeBonus));
    const offsetRange = (barWidth - width) / 2;
    const offset = (Math.random() - 0.5) * offsetRange * 1.4;
    this.catchGreenZone.setSize(width, 34);
    this.catchGreenZone.setX(offset);
  }

  private updateCatchPointerGraphics(): void {
    this.catchPointer.clear();
    this.catchPointer.lineStyle(3, 0xFFFFFF, 1);
    this.catchPointer.lineStyle(1, 0x000000, 0.5);
    this.catchPointer.strokeRect(this.pointerX - 2, -18, 4, 36);
  }

  private catchAttempt(): void {
    if (this.isFishing === false || this.time.now < this.freezeUntil) return;
    const now = this.time.now;
    this.freezeUntil = now + 220;

    const inZone = Math.abs(this.pointerX - this.catchGreenZone.x) < (this.catchGreenZone.width / 2 + 4);

    // Shake feedback
    this.catchContainer.setPosition(
      this.scale.width / 2 + (Math.random() - 0.5) * 6,
      this.scale.height / 2 + (Math.random() - 0.5) * 6
    );
    this.time.delayedCall(80, () => {
      this.catchContainer.setPosition(this.scale.width / 2, this.scale.height / 2);
    });

    const attemptLine = this.add.text(this.pointerX, -16, inZone ? '✓' : '✗', {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: inZone ? '#00ff88' : '#ff3344'
    }).setOrigin(0.5).setDepth(28);
    this.catchContainer.add(attemptLine);
    this.time.delayedCall(300, () => attemptLine.destroy());

    if (inZone) {
      this.successes++;
      this.catchProgress += 34;
      if (this.catchProgress > 100) this.catchProgress = 100;
      if (this.successes >= this.successesNeeded) {
        this.catchComplete();
        return;
      }
    } else {
      this.misses++;
      if (this.misses >= this.maxMisses) {
        this.catchFail();
        return;
      }
    }

    this.attemptText.setText(`Попытки: ${this.successes + this.misses} / 6`);
    this.catchProgressBar.width = (this.catchProgress / 100) * 300;
    this.catchProgressBar.x = -148;

    // Unfreeze after a short pause
    this.time.delayedCall(400, () => {
      this.freezeUntil = 0;
    });
  }

  private catchComplete(): void {
    if (!this.currentFish) {
      this.isFishing = false;
      this.catchContainer.setVisible(false);
      this.catchContainer.removeInteractive();
      return;
    }

    this.isFishing = false;
    this.catchContainer.setVisible(false);
    this.catchContainer.removeInteractive();

    const fishId = this.currentFish;
    const quality = this.currentFishQuality;
    this.nightCatch.push({ fishId, quality });
    const fish = FISH_CONFIG[fishId];

    // Quest progress for this catch, in the zone where it was caught
    const distFromDock = Math.hypot(this.boat.x - this.dockX, this.boat.y - this.dockY);
    const zone = this.zoneKeyFromDist(distFromDock);
    const prevCompleted = [...this.playerState.quests.completedQuests];
    this.playerState = updateQuestsOnCatch(this.playerState, fishId, 1, zone);

    // Rare fish catch → note discovery (catch_rare trigger)
    if (fish.difficulty >= 0.8) {
      const newlyDiscovered = checkNoteDiscovery(this.playerState, { type: 'catch_rare', fish: fishId });
      this.playerState = checkAndDiscoverNotes(this.playerState, { type: 'catch_rare', fish: fishId });
      this.showNoteDiscoveryFeedback(newlyDiscovered, this.boat.x, this.boat.y - 30);
    }

    // Quest completed during this catch → note discovery (quest_complete trigger)
    const newlyCompleted = this.playerState.quests.completedQuests.filter(
      q => !prevCompleted.includes(q)
    );
    if (newlyCompleted.length > 0) {
      const newlyDiscovered = checkNoteDiscovery(this.playerState, { type: 'quest_complete' });
      this.playerState = checkAndDiscoverNotes(this.playerState, { type: 'quest_complete' });
      this.showNoteDiscoveryFeedback(newlyDiscovered, this.boat.x, this.boat.y - 30);
    }

    savePlayerState(this.playerState);

    this.showFloatingText(`Поймано: ${fish.name}`, this.boat.x, this.boat.y - 30, 0x00ff88);
    this.time.delayedCall(800, () => {
      // Resume: allow moving again immediately
    });
  }

  private catchFail(): void {
    this.isFishing = false;
    this.catchContainer.setVisible(false);
    this.catchContainer.removeInteractive();
    this.showFloatingText('Рыба сошла с крючка', this.boat.x, this.boat.y - 30, 0xff3344);
  }

  /* ------------------------------------------------------------------ */
  /* Lantern / light / fog                                              */
  /* ------------------------------------------------------------------ */

  private createLightAndFog(): void {
    // Lantern light postFX: covers whole screen, spot light follows boat
    this.lightOverlay = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x050508, 0.6).setOrigin(0).setDepth(20);
    this.lightOverlay.setPostPipeline('LanternLight');
    this.lightPipeline = this.lightOverlay.postPipelines[0];
    // Post-pipelines only exist on the WebGL renderer; degrade gracefully otherwise
    if (this.lightPipeline && this.lightPipeline.shader) {
      this.lightPipeline.shader.set2f('uResolution', this.scale.width, this.scale.height);
      this.lightPipeline.shader.set3f('uLightColor', 1, 0.84, 0.2);
      this.lightPipeline.shader.set1f('uVignetteStrength', 0.85);
      this.lightPipeline.shader.set1f('uFlickerIntensity', 0.05);
    }

    // Visible glow around the boat — works even without WebGL post-pipeline shaders
    this.boatLightGlow = this.add.graphics().setDepth(21);
    this.boatLightGlow.setBlendMode(Phaser.BlendModes.ADD);

    // Fog overlay for fog zone
    this.fogOverlay = this.add.graphics().setDepth(19);
    this.fogOverlay.fillStyle(0x2a3a4a, 1);
    this.fogOverlay.fillCircle(this.dockX, this.dockY, 900);
    this.fogOverlay.setPostPipeline('FogEffect');
    this.fogPipeline = this.fogOverlay.postPipelines[0];
    if (this.fogPipeline && this.fogPipeline.shader) {
      this.fogPipeline.shader.set3f('uFogColor', 0.16, 0.22, 0.28);
      this.fogPipeline.shader.set1f('uFogSpeed', 1.0);
    }
    this.fogOverlay.setAlpha(0);
  }

  private updateLanternHUD(): void {
    const total = this.lanternDurationMs;
    const left = this.lanternTimeLeftMs;
    const pct = left / total;

    const m = Math.floor(left / 60000);
    const s = Math.floor((left % 60000) / 1000);
    this.lanternText.setText(`Фонарь: ${m}:${s.toString().padStart(2, '0')}`);

    // Color by threshold
    if (pct <= 0.1) {
      this.lanternText.setColor('#ff3344');
    } else if (pct <= 0.3) {
      this.lanternText.setColor('#ff8c00');
    } else {
      this.lanternText.setColor('#e8e8e0');
    }

    // Timer bar
    this.timerBar.width = Math.max(0, 200 * pct);
    this.timerBar.x = 140 - this.timerBar.width / 2;

    // Light radius shrinks as oil runs out
    const baseRadius = getLanternRadiusPx(this.playerState);
    const radius = Math.max(50, baseRadius * pct);
    if (this.lightPipeline && this.lightPipeline.shader) {
      this.lightPipeline.shader.set2f('uLightPos', this.boat.x, this.boat.y);
      this.lightPipeline.shader.set1f('uLightRadius', radius);

      // Flicker intensifies when low
      let flicker = 0.04;
      if (pct <= 0.4) flicker = 0.08 + (0.4 - pct) * 0.3;
      if (pct <= 0.1) flicker = 0.25;
      this.lightPipeline.shader.set1f('uFlickerIntensity', flicker);
    }
  }

  private updateLightAndFog(): void {
    // Boat glow always visible (works without WebGL post-pipeline)
    this.updateBoatGlow();

    if (!this.lightOverlay || !this.lightPipeline || !this.lightPipeline.shader) return;
    const total = this.lanternDurationMs;
    const pct = this.lanternTimeLeftMs / total;
    const baseRadius = getLanternRadiusPx(this.playerState);
    const radius = Math.max(50, baseRadius * pct);
    this.lightPipeline.shader.set2f('uLightPos', this.boat.x, this.boat.y);
    this.lightPipeline.shader.set1f('uLightRadius', radius);

    let flicker = 0.04;
    if (pct <= 0.4) flicker = 0.08 + (0.4 - pct) * 0.3;
    if (pct <= 0.1) flicker = 0.25;
    this.lightPipeline.shader.set1f('uFlickerIntensity', flicker);

    // Fog density by distance from dock
    const dist = Math.hypot(this.boat.x - this.dockX, this.boat.y - this.dockY);
    let fogAlpha = 0;
    let fogDensity = 0;
    if (dist > 560) {
      fogAlpha = 0.45;
      fogDensity = 0.5;
      if (dist > 700) { fogAlpha = 0.7; fogDensity = 0.9; }
    }
    this.fogOverlay.setAlpha(fogAlpha);
    if (this.fogPipeline && this.fogPipeline.shader) {
      this.fogPipeline.shader.set1f('uDensity', fogDensity);
    }
    // Center fog on boat when in fog zone for atmosphere
    if (fogAlpha > 0) {
      this.fogOverlay.setPosition(this.boat.x, this.boat.y);
    } else {
      this.fogOverlay.setPosition(this.dockX, this.dockY);
    }
  }

  /** Draws an additive-blend glow around the boat so it is visible even on canvas/WebGL fallback. */
  private updateBoatGlow(): void {
    if (!this.boatLightGlow || !this.boat) return;
    this.boatLightGlow.clear();
    // Outer halo — light source around the boat so it is visible in the dark.
    // Radius scales with lantern upgrade (see getLanternRadiusPx in core/player).
    const baseRadius = getLanternRadiusPx(this.playerState);
    const scale = baseRadius / 200;
    this.boatLightGlow.fillStyle(0xFFD700, 0.25);
    this.boatLightGlow.fillCircle(this.boat.x, this.boat.y, 150 * scale);
    // Mid glow
    this.boatLightGlow.fillStyle(0xFFE082, 0.5);
    this.boatLightGlow.fillCircle(this.boat.x, this.boat.y, 80 * scale);
    // Bright core at the boat
    this.boatLightGlow.fillStyle(0xFFF8DC, 0.9);
    this.boatLightGlow.fillCircle(this.boat.x, this.boat.y, 28 * scale);
  }

  private updateZoneText(distFromDock: number): void {
    if (!this.zoneText) return;
    let zone = 'Мелководье';
    if (distFromDock > 560) zone = 'Большая вода';
    if (distFromDock > 720) zone = 'Туман';
    this.zoneText.setText(`Зона: ${zone}`);
  }

  /** Lowercase zone key matching PlayerState.currentZone and notes.ts zone matching */
  private zoneKeyFromDist(distFromDock: number): 'shallow' | 'deep' | 'fog' {
    if (distFromDock > 720) return 'fog';
    if (distFromDock > 560) return 'deep';
    return 'shallow';
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                                */
  /* ------------------------------------------------------------------ */

  private createHUD(): void {
    const x = 20, y = 20;

    this.lanternText = this.add.text(x, y, 'Фонарь: 4:00', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#e8e8e0',
      stroke: '#000000', strokeThickness: 2
    }).setDepth(24);

    this.timerBarBg = this.add.rectangle(140, y + 12, 200, 10, 0x0a0a12).setDepth(24);
    this.timerBar = this.add.rectangle(140, y + 12, 200, 10, 0x00ff88).setOrigin(0.5, 0.5).setDepth(24);

    this.zoneText = this.add.text(x, y + 34, 'Зона: Мелководье', {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#8a8a9a'
    }).setDepth(24);

    this.holdText = this.add.text(x, y + 60, `Трюм: ${this.playerState.economy.cargo.reduce((s, f) => s + f.count, 0)} / ${this.playerState.economy.maxCargoCapacity}`, {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#e8e8e0'
    }).setDepth(24);

    const money = this.add.text(this.scale.width - 20, y, `💰 ${this.playerState.economy.money}`, {
      fontFamily: 'Georgia, serif', fontSize: '18px', color: '#FFD700'
    }).setOrigin(1, 0).setDepth(24);
  }

  /* ------------------------------------------------------------------ */
  /* Return / death                                                     */
  /* ------------------------------------------------------------------ */

  private tryReturnToVillage(): void {
    const dist = Math.hypot(this.boat.x - this.dockX, this.boat.y - (this.dockY - 70));
    if (dist > 130) {
      this.showFloatingText('Слишком далеко от пристани', this.boat.x, this.boat.y - 30, 0xff3344);
      return;
    }
    this.returnToVillage();
  }

  private returnToVillage(): void {
    if (this.gameEnded) return;
    this.gameEnded = true;

    // Add night catch to hold
    let lost = 0;
    for (const c of this.nightCatch) {
      const result = addFishToHold(this.playerState, c.fishId, 1, c.quality);
      if (result.success) {
        this.playerState = result.newState;
      } else {
        lost++;
      }
    }

    // Survived the night
    this.playerState.stats = { ...this.playerState.stats };
    this.playerState.stats.totalNightsSurvived += 1;

    // Successful escape from the night → note discovery (final_escape trigger)
    const newlyDiscovered = checkNoteDiscovery(this.playerState, { type: 'final_escape' });
    this.playerState = checkAndDiscoverNotes(this.playerState, { type: 'final_escape' });

    savePlayerState(this.playerState);
    this.showNoteDiscoveryFeedback(newlyDiscovered, this.scale.width / 2, this.scale.height / 2);

    this.showFloatingText(
      lost > 0 ? `Трюм полон. Потеряно ${lost} экземпляров` : 'Возвращение в деревню',
      this.scale.width / 2, this.scale.height / 2, 0xFFD700
    );

    this.time.delayedCall(1200, () => {
      this.scene.start('VillageScene', { playerState: this.playerState });
    });
  }

  private showNoteDiscoveryFeedback(newNoteIds: string[], x: number, y: number): void {
    if (newNoteIds.length === 0) return;
    const titles = newNoteIds
      .map(id => NOTES[id as keyof typeof NOTES].title)
      .join(', ');
    if (titles) {
      this.showFloatingText(`Записка найдена: ${titles}`, x, y, 0xFFD700);
    }
  }

  private die(): void {
    if (this.isDead) return;
    this.isDead = true;
    this.gameEnded = true;

    this.playerState = loseCargo(this.playerState);
    savePlayerState(this.playerState);

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    const overlay = this.add.rectangle(cx, cy, this.scale.width, this.scale.height, 0x000000, 0).setDepth(40);
    this.tweens.add({ targets: overlay, alpha: 0.8, duration: 1800 });

    this.add.text(cx, cy - 30, 'Фонарь погас...', {
      fontFamily: 'Georgia, serif', fontSize: '32px', color: '#ff3344', stroke: '#000000', strokeThickness: 4
    }).setOrigin(0.5).setDepth(41).setAlpha(0);

    this.add.text(cx, cy + 10, 'Вы пропали в бездне', {
      fontFamily: 'Georgia, serif', fontSize: '18px', color: '#e8e8e0'
    }).setOrigin(0.5).setDepth(41).setAlpha(0);

    this.tweens.add({ targets: [this.children.getAll() as unknown as Phaser.GameObjects.GameObject[]], alpha: 1, duration: 1000 });

    this.time.delayedCall(2500, () => {
      this.scene.start('MenuScene');
    });
  }

  private showFloatingText(text: string, x: number, y: number, color: number): void {
    const float = this.add.text(x, y, text, {
      fontFamily: 'Georgia, serif', fontSize: '16px',
      color: `#${color.toString(16).padStart(6, '0')}`,
      stroke: '#000000', strokeThickness: 2
    }).setOrigin(0.5).setDepth(30);
    this.tweens.add({
      targets: float, y: y - 40, alpha: 0, duration: 1400,
      onComplete: () => float.destroy()
    });
  }

  /* ------------------------------------------------------------------ */
  /* Minigame pointer animation (runs every frame)                      */
  /* ------------------------------------------------------------------ */

  private animatePointer(delta: number): void {
    if (!this.isFishing || this.time.now < this.freezeUntil) return;
    const barLeft = -150;
    const barRight = 150;
    this.pointerX += this.pointerDir * this.pointerSpeed * (delta / 1000);
    if (this.pointerX >= barRight) { this.pointerX = barRight; this.pointerDir = -1; }
    if (this.pointerX <= barLeft) { this.pointerX = barLeft; this.pointerDir = 1; }
    this.updateCatchPointerGraphics();
  }
}

