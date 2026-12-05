// BootScene - loads all assets and initializes shaders

import { Scene } from 'phaser';
import { FISH_CONFIG, UPGRADE_CONFIG, ZONES, GAME_CONFIG } from '@config/constants';

export class BootScene extends Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // Show loading progress
    this.add.text(50, 300, 'Загрузка...', { fontSize: '24px', color: '#e8e8e0' });

    // Generate procedural graphics instead of loading images
    this.generateGraphics();

    // Load audio (placeholder - would load actual files in production)
    // this.load.audio('waves', 'assets/audio/waves.ogg');
    // this.load.audio('creak', 'assets/audio/creak.ogg');
    // etc.
  }

  create(): void {
    // Initialize shader programs
    this.initShaders();

    // Start menu scene
    this.scene.start('MenuScene');
  }

  private generateGraphics(): void {
    const graphics = this.make.graphics({ x: 0, y: 0 }, false);

    // Boat texture
    this.generateBoatTexture(graphics);

    // Fish textures
    this.generateFishTextures(graphics);

    // Dock texture
    this.generateDockTexture(graphics);

    // UI elements
    this.generateUITextures(graphics);

    // Particle textures
    this.generateParticleTextures(graphics);

    graphics.destroy();
  }

  private generateBoatTexture(graphics: Phaser.GameObjects.Graphics): void {
    // Simple boat shape - viewed from top
    const boatWidth = 48;
    const boatHeight = 32;

    // Hull
    graphics.fillStyle(0x3d2b1f);
    graphics.beginPath();
    graphics.moveTo(boatWidth / 2, 0); // Bow
    graphics.lineTo(boatWidth, boatHeight * 0.3);
    graphics.lineTo(boatWidth * 0.85, boatHeight);
    graphics.lineTo(boatWidth * 0.15, boatHeight);
    graphics.lineTo(0, boatHeight * 0.3);
    graphics.closePath();
    graphics.fillPath();

    // Deck
    graphics.fillStyle(0x4a3728);
    graphics.beginPath();
    graphics.moveTo(boatWidth / 2, 4);
    graphics.lineTo(boatWidth * 0.9, boatHeight * 0.35);
    graphics.lineTo(boatWidth * 0.8, boatHeight * 0.85);
    graphics.lineTo(boatWidth * 0.2, boatHeight * 0.85);
    graphics.lineTo(boatWidth * 0.1, boatHeight * 0.35);
    graphics.closePath();
    graphics.fillPath();

    // Cabin
    graphics.fillStyle(0x2d1f15);
    graphics.fillRect(boatWidth * 0.3, boatHeight * 0.2, boatWidth * 0.4, boatHeight * 0.35);

    // Lantern on bow
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(boatWidth / 2, 2, 4);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillCircle(boatWidth / 2, 2, 2);

    // Generate texture
    graphics.generateTexture('boat', boatWidth, boatHeight);
    graphics.clear();

    // Upgraded boat textures
    this.generateUpgradedBoatTextures(graphics, boatWidth, boatHeight);
  }

  private generateUpgradedBoatTextures(graphics: Phaser.GameObjects.Graphics, w: number, h: number): void {
    // Level 1 - reinforced hull (darker, metal plates)
    graphics.fillStyle(0x2d2018);
    graphics.beginPath();
    graphics.moveTo(w / 2, 0);
    graphics.lineTo(w, h * 0.3);
    graphics.lineTo(w * 0.85, h);
    graphics.lineTo(w * 0.15, h);
    graphics.lineTo(0, h * 0.3);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(0x3d2b1f);
    graphics.fillRect(w * 0.2, h * 0.1, w * 0.6, h * 0.8);

    graphics.fillStyle(0x5a4a3a);
    graphics.fillRect(w * 0.35, h * 0.2, w * 0.3, h * 0.35);

    // Metal plates
    graphics.fillStyle(0x6a6a6a);
    for (let i = 0; i < 4; i++) {
      graphics.fillRect(w * 0.15 + i * w * 0.18, h * 0.15, w * 0.15, h * 0.7);
    }

    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(w / 2, 2, 5);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillCircle(w / 2, 2, 3);

    graphics.generateTexture('boat_level1', w, h);
    graphics.clear();

    // Level 2 - black wood, ancient
    graphics.fillStyle(0x1a1008);
    graphics.beginPath();
    graphics.moveTo(w / 2, 0);
    graphics.lineTo(w, h * 0.3);
    graphics.lineTo(w * 0.85, h);
    graphics.lineTo(w * 0.15, h);
    graphics.lineTo(0, h * 0.3);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(0x2a1a0a);
    graphics.fillRect(w * 0.2, h * 0.1, w * 0.6, h * 0.8);

    graphics.fillStyle(0x3a2a1a);
    graphics.fillRect(w * 0.35, h * 0.2, w * 0.3, h * 0.35);

    // Glowing runes
    graphics.fillStyle(0x00ffff);
    graphics.fillCircle(w * 0.3, h * 0.5, 3);
    graphics.fillCircle(w * 0.7, h * 0.5, 3);

    // Better lantern
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(w / 2, 2, 6);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillCircle(w / 2, 2, 4);

    graphics.generateTexture('boat_level2', w, h);
    graphics.clear();
  }

  // Phaser 3 Graphics has no ellipse() method, so we draw ellipses manually
  private fillEllipse(graphics: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number): void {
    graphics.beginPath();
    const segments = 32;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      if (i === 0) {
        graphics.moveTo(x, y);
      } else {
        graphics.lineTo(x, y);
      }
    }
    graphics.closePath();
    graphics.fillPath();
  }

  private generateFishTextures(graphics: Phaser.GameObjects.Graphics): void {
    const fishTypes = Object.keys(FISH_CONFIG);

    for (const fishId of fishTypes) {
      const fish = FISH_CONFIG[fishId as keyof typeof FISH_CONFIG];
      const size = Math.max(24, Math.min(80, 20 + fish.weight * 6));
      const w = size;
      const h = size * 0.5;

      // Body color based on zone (first zone in array)
      let bodyColor = 0x888888;
      const zone = fish.zone[0];
      if (zone === 'shallow') bodyColor = 0x88aa88;
      else if (zone === 'deep') bodyColor = 0x6688aa;
      else if (zone === 'fog') bodyColor = 0x444466;

      // Difficulty-based glow (using difficulty as proxy for rarity)
      let glowColor = 0xFFFFFF;
      if (fish.difficulty > 0.8) glowColor = 0xFFD700;
      else if (fish.difficulty > 0.7) glowColor = 0x00FFFF;
      else if (fish.difficulty > 0.5) glowColor = 0xFF66AA;

      graphics.fillStyle(bodyColor);
      graphics.beginPath();
      this.fillEllipse(graphics, w * 0.5, h * 0.5, w * 0.45, h * 0.3);
      graphics.fillPath();

      // Tail
      graphics.fillStyle(bodyColor);
      graphics.beginPath();
      graphics.moveTo(w * 0.05, h * 0.5);
      graphics.lineTo(w * 0.25, h * 0.15);
      graphics.lineTo(w * 0.25, h * 0.85);
      graphics.closePath();
      graphics.fillPath();

      // Eye
      graphics.fillStyle(0x000000);
      graphics.fillCircle(w * 0.75, h * 0.4, Math.max(2, size / 20));

      // Glow for rare fish (using difficulty as proxy)
      if (fish.difficulty > 0.8) {
        graphics.fillStyle(glowColor, 0.5);
        graphics.fillCircle(w * 0.5, h * 0.5, w * 0.5);
      }

      graphics.generateTexture(`fish_${fishId}`, w, h);
      graphics.clear();
    }
  }

  private generateDockTexture(graphics: Phaser.GameObjects.Graphics): void {
    const w = 200;
    const h = 120;

    // Water under dock
    graphics.fillStyle(0x1a2a3a);
    graphics.fillRect(0, 0, w, h);

    // Dock planks
    graphics.fillStyle(0x3d2b1f);
    for (let x = 0; x < w; x += 16) {
      graphics.fillRect(x, 0, 14, h);
    }

    // Support posts
    graphics.fillStyle(0x2d1f15);
    for (let x = 10; x < w; x += 40) {
      graphics.fillRect(x, h - 40, 12, 40);
    }

    // Lantern post on dock
    graphics.fillStyle(0x2d1f15);
    graphics.fillRect(w / 2 - 4, 10, 8, 60);
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(w / 2, 15, 8);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillCircle(w / 2, 15, 4);

    graphics.generateTexture('dock', w, h);
    graphics.clear();
  }

  private generateUITextures(graphics: Phaser.GameObjects.Graphics): void {
    // Lantern UI icon
    const iconSize = 64;
    graphics.fillStyle(0x1a1a2a);
    graphics.fillRoundedRect(0, 0, iconSize, iconSize, 8);
    graphics.fillStyle(0x3d2b1f);
    graphics.fillRect(iconSize * 0.3, iconSize * 0.1, iconSize * 0.4, iconSize * 0.3);
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(iconSize * 0.5, iconSize * 0.55, iconSize * 0.25);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillCircle(iconSize * 0.5, iconSize * 0.55, iconSize * 0.12);
    graphics.generateTexture('ui_lantern', iconSize, iconSize);
    graphics.clear();

    // Fish icon
    graphics.fillStyle(0x1a1a2a);
    graphics.fillRoundedRect(0, 0, iconSize, iconSize, 8);
    graphics.fillStyle(0x88aa88);
    graphics.beginPath();
    this.fillEllipse(graphics, iconSize * 0.5, iconSize * 0.5, iconSize * 0.35, iconSize * 0.2);
    graphics.fillPath();
    graphics.beginPath();
    graphics.moveTo(iconSize * 0.15, iconSize * 0.5);
    graphics.lineTo(iconSize * 0.3, iconSize * 0.25);
    graphics.lineTo(iconSize * 0.3, iconSize * 0.75);
    graphics.closePath();
    graphics.fillPath();
    graphics.generateTexture('ui_fish', iconSize, iconSize);
    graphics.clear();

    // Money icon
    graphics.fillStyle(0x1a1a2a);
    graphics.fillRoundedRect(0, 0, iconSize, iconSize, 8);
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(iconSize * 0.5, iconSize * 0.5, iconSize * 0.3);
    graphics.fillStyle(0xFFA500);
    graphics.fillCircle(iconSize * 0.5, iconSize * 0.5, iconSize * 0.2);
    graphics.generateTexture('ui_money', iconSize, iconSize);
    graphics.clear();

    // Upgrade icon placeholder
    graphics.fillStyle(0x1a1a2a);
    graphics.fillRoundedRect(0, 0, iconSize, iconSize, 8);
    graphics.lineStyle(2, 0xFFD700);
    graphics.strokeCircle(iconSize * 0.5, iconSize * 0.5, iconSize * 0.3);
    graphics.generateTexture('ui_upgrade', iconSize, iconSize);
    graphics.clear();

    // Note icon
    graphics.fillStyle(0x1a1a2a);
    graphics.fillRoundedRect(0, 0, iconSize, iconSize, 8);
    graphics.fillStyle(0xFFF8DC);
    graphics.fillRoundedRect(iconSize * 0.2, iconSize * 0.2, iconSize * 0.6, iconSize * 0.6, 4);
    graphics.fillStyle(0x3d2b1f);
    for (let i = 0; i < 3; i++) {
      graphics.fillRect(iconSize * 0.3, iconSize * 0.35 + i * iconSize * 0.15, iconSize * 0.4, 2);
    }
    graphics.generateTexture('ui_note', iconSize, iconSize);
    graphics.clear();
  }

  private generateParticleTextures(graphics: Phaser.GameObjects.Graphics): void {
    // Lantern light particle
    graphics.fillStyle(0xFFD700);
    graphics.fillCircle(4, 4, 4);
    graphics.generateTexture('particle_light', 8, 8);
    graphics.clear();

    // Water ripple
    graphics.lineStyle(1, 0x4a6a8a, 0.5);
    graphics.strokeCircle(8, 8, 6);
    graphics.generateTexture('particle_ripple', 16, 16);
    graphics.clear();

    // Fog particle
    graphics.fillStyle(0x8a9ab0, 0.3);
    graphics.fillCircle(16, 16, 16);
    graphics.generateTexture('particle_fog', 32, 32);
    graphics.clear();

    // Tentacle particle (for death)
    graphics.fillStyle(0x2a1a3a);
    graphics.fillRoundedRect(0, 0, 32, 8, 4);
    graphics.generateTexture('particle_tentacle', 32, 8);
    graphics.clear();
  }

  private initShaders(): void {
    // Lantern light shader - radial gradient with flicker
    const lanternShader = `
      precision mediump float;
      uniform sampler2D uMainSampler;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec2 uLightPos;
      uniform float uLightRadius;
      uniform float uFlickerIntensity;
      uniform vec3 uLightColor;
      uniform float uVignetteStrength;

      varying vec2 outTexCoord;

      void main() {
        vec2 uv = outTexCoord;
        vec2 screenPos = uv * uResolution;
        float dist = distance(screenPos, uLightPos);
        float radius = uLightRadius;

        // Smooth falloff
        float light = smoothstep(radius, radius * 0.3, dist);
        light = 1.0 - light;

        // Flicker
        float flicker = sin(uTime * 50.0 + uv.x * 10.0) * uFlickerIntensity;
        light *= (1.0 + flicker);

        // Vignette
        vec2 center = vec2(0.5, 0.5);
        float vignetteDist = distance(uv, center) * 1.4;
        float vignette = 1.0 - smoothstep(0.5, 1.0, vignetteDist) * uVignetteStrength;

        vec4 color = texture2D(uMainSampler, uv);
        color.rgb = color.rgb * light * vignette + uLightColor * light * 0.3;
        color.a = color.a;

        gl_FragColor = color;
      }
    `;

    // Fog shader
    const fogShader = `
      precision mediump float;
      uniform sampler2D uMainSampler;
      uniform float uTime;
      uniform float uDensity;
      uniform vec3 uFogColor;
      uniform float uFogSpeed;

      varying vec2 outTexCoord;

      void main() {
        vec2 uv = outTexCoord;
        vec4 color = texture2D(uMainSampler, uv);

        // Animated noise for fog
        float noise = sin(uv.x * 10.0 + uTime * uFogSpeed) * cos(uv.y * 10.0 + uTime * uFogSpeed * 0.7);
        noise += sin(uv.x * 5.0 - uTime * uFogSpeed * 1.3) * cos(uv.y * 5.0 - uTime * uFogSpeed * 0.9);
        noise *= 0.5;

        float fogAmount = uDensity * (0.5 + noise * 0.5);
        fogAmount = clamp(fogAmount, 0.0, 1.0);

        color.rgb = mix(color.rgb, uFogColor, fogAmount);
        gl_FragColor = color;
      }
    `;

    // Register post-pipelines by name so scenes can attach them via setPostPipeline('LanternLight')
    // Phaser 3.90 has no renderer.addPipeline; use renderer.pipelines.addPostPipeline(name, Class).
    class LanternLightPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
      constructor(game: Phaser.Game) {
        super({ game, fragShader: lanternShader });
      }
    }
    class FogEffectPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
      constructor(game: Phaser.Game) {
        super({ game, fragShader: fogShader });
      }
    }

    // Post-pipelines only exist on the WebGL renderer
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.game.renderer.pipelines.addPostPipeline('LanternLight', LanternLightPipeline);
      this.game.renderer.pipelines.addPostPipeline('FogEffect', FogEffectPipeline);
    }
  }
}