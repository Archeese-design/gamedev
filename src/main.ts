// Main entry point - Phaser game configuration and boot

import 'phaser';
import { BootScene } from '@scenes/BootScene';
import { MenuScene } from '@scenes/MenuScene';
import { VillageScene } from '@scenes/VillageScene';
import { NightScene } from '@scenes/NightScene';
import { JournalScene } from '@scenes/JournalScene';

// Game configuration
const GAME_WIDTH = 1280;
const GAME_HEIGHT = 720;

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: 'game',
  backgroundColor: '#0a0a12',
  pixelArt: false,
  antialias: true,
  roundPixels: false,
  physics: {
    default: 'arcade',
    arcade: {
      debug: false,
      gravity: { x: 0, y: 0 }
    }
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    min: {
      width: 640,
      height: 360
    },
    max: {
      width: 1920,
      height: 1080
    }
  },
  render: {
    antialias: true,
    pixelArt: false,
    transparent: false,
    clearBeforeRender: true,
    preserveDrawingBuffer: false
  },
  scene: [BootScene, MenuScene, VillageScene, NightScene, JournalScene],
};

// Initialize game when DOM is ready
window.addEventListener('load', () => {
  const game = new Phaser.Game(config);
  // Exposed for E2E test scene assertions (harmless in production builds)
  (window as any).__TEST_GAME__ = game;
});

// Export for testing
export { config, GAME_WIDTH, GAME_HEIGHT };