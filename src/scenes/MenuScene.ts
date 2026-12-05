// MenuScene - main menu with continue/new game options

import { Scene } from 'phaser';
import { hasSave, loadGame, deleteSave, createInitialPlayerState, loadPlayerState } from '@core/player';
import { GAME_CONFIG } from '@config/constants';

const GAME_VERSION = '1.0.0';

export class MenuScene extends Scene {
  private saveExists: boolean = false;
  private saveInfo: { timestamp: number; version?: string } | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    this.checkSave();
    this.createBackground();
    this.createTitle();
    this.createMenu();
    this.createVersion();
  }

  private checkSave(): void {
    this.saveExists = hasSave();
    if (this.saveExists) {
      const saveData = loadGame();
      if (saveData) {
        this.saveInfo = {
          timestamp: saveData.timestamp,
          version: GAME_VERSION
        };
      }
    }
  }

  private createBackground(): void {
    // Dark atmospheric background
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a12).setOrigin(0);

    // Subtle vignette
    const vignette = this.add.graphics();
    vignette.fillStyle(0x000000, 0.5);
    vignette.fillRect(0, 0, this.scale.width, this.scale.height);
    vignette.setDepth(1);

    // Animated fog particles
    this.createFogParticles();
  }

  private createFogParticles(): void {
    const particles = this.add.particles(0, 0, 'particle_fog', {
      x: { min: 0, max: this.scale.width },
      y: { min: 0, max: this.scale.height },
      lifespan: { min: 10000, max: 20000 },
      speedX: { min: -5, max: 5 },
      speedY: { min: -2, max: 2 },
      scale: { start: 0.5, end: 0 },
      alpha: { start: 0.1, end: 0 },
      quantity: 1,
      frequency: 500,
      blendMode: 'ADD'
    });
    particles.setDepth(2);
  }

  private createTitle(): void {
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2 - 100;

    // Main title
    const title = this.add.text(centerX, centerY, 'ПОКА ГОРИТ ФОНАРЬ', {
      fontFamily: 'Georgia, serif',
      fontSize: '48px',
      color: '#FFD700',
      align: 'center',
      stroke: '#000000',
      strokeThickness: 4
    }).setOrigin(0.5).setDepth(10);

    // Subtitle
    this.add.text(centerX, centerY + 60, 'Морской хоррор о рыбалке и выживании', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#8a8a9a',
      align: 'center'
    }).setOrigin(0.5).setDepth(10);

    // Lantern animation on title
    this.tweens.add({
      targets: title,
      alpha: { from: 1, to: 0.7 },
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  private createMenu(): void {
    const centerX = this.scale.width / 2;
    const startY = this.scale.height / 2 + 50;
    const buttonWidth = 300;
    const buttonHeight = 50;
    const spacing = 20;

    const buttons = [
      { text: this.saveExists ? 'Продолжить' : 'Новая игра', action: () => this.startGame(false), color: 0x2d5a2d },
      { text: 'Новая игра', action: () => this.startGame(true), color: 0x5a2d2d },
      { text: 'Журнал записок', action: () => this.scene.start('JournalScene', { playerState: loadPlayerState() || createInitialPlayerState() }), color: 0x2d2d5a },
      { text: 'Выход', action: () => window.close(), color: 0x5a5a2d }
    ];

    if (this.saveExists) {
      buttons.splice(2, 0, {
        text: 'Удалить сохранение',
        action: () => this.confirmDeleteSave(),
        color: 0x5a2d2d
      });
    }

    buttons.forEach((btn, index) => {
      const y = startY + index * (buttonHeight + spacing);
      this.createButton(centerX, y, buttonWidth, buttonHeight, btn.text, btn.color, btn.action);
    });

    // Save info
    if (this.saveExists && this.saveInfo) {
      const date = new Date(this.saveInfo.timestamp).toLocaleString('ru-RU');
      this.add.text(centerX, startY + buttons.length * (buttonHeight + spacing) + 20,
        `Последнее сохранение: ${date}`, {
        fontFamily: 'Georgia, serif',
        fontSize: '14px',
        color: '#6a6a7a',
        align: 'center'
      }).setOrigin(0.5).setDepth(10);
    }
  }

  private createButton(
    x: number, y: number, width: number, height: number,
    text: string, color: number, callback: () => void
  ): void {
    const container = this.add.container(x, y).setDepth(10);
    container.setSize(width, height);
    container.setInteractive(new Phaser.Geom.Rectangle(-width/2, -height/2, width, height), Phaser.Geom.Rectangle.Contains);

    const bg = this.add.graphics();
    bg.fillStyle(color, 0.8);
    bg.fillRoundedRect(-width/2, -height/2, width, height, 8);
    bg.lineStyle(2, 0xFFD700, 0.5);
    bg.strokeRoundedRect(-width/2, -height/2, width, height, 8);
    container.add(bg);

    const label = this.add.text(0, 0, text, {
      fontFamily: 'Georgia, serif',
      fontSize: '20px',
      color: '#e8e8e0',
      align: 'center'
    }).setOrigin(0.5);
    container.add(label);

    // Hover effects
    container.on('pointerover', () => {
      bg.clear();
      bg.fillStyle(color, 1);
      bg.fillRoundedRect(-width/2, -height/2, width, height, 8);
      bg.lineStyle(2, 0xFFD700, 1);
      bg.strokeRoundedRect(-width/2, -height/2, width, height, 8);
      label.setColor('#FFD700');
      this.tweens.add({ targets: container, scale: 1.02, duration: 100 });
    });

    container.on('pointerout', () => {
      bg.clear();
      bg.fillStyle(color, 0.8);
      bg.fillRoundedRect(-width/2, -height/2, width, height, 8);
      bg.lineStyle(2, 0xFFD700, 0.5);
      bg.strokeRoundedRect(-width/2, -height/2, width, height, 8);
      label.setColor('#e8e8e0');
      this.tweens.add({ targets: container, scale: 1, duration: 100 });
    });

    container.on('pointerdown', () => {
      this.tweens.add({ targets: container, scale: 0.98, duration: 50, yoyo: true, onComplete: callback });
    });

    // Keyboard navigation
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (container.getBounds().contains(this.input.mousePointer.x, this.input.mousePointer.y)) {
        callback();
      }
    });
  }

  private confirmDeleteSave(): void {
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    const overlay = this.add.rectangle(centerX, centerY, this.scale.width, this.scale.height, 0x000000, 0.8).setDepth(20);
    const panel = this.add.rectangle(centerX, centerY, 400, 200, 0x1a1a2a).setDepth(21);
    this.add.rectangle(centerX, centerY, 400, 200, 0x000000, 0).setStrokeStyle(2, 0xFFD700).setDepth(21);

    this.add.text(centerX, centerY - 50, 'Удалить сохранение?', {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#FFD700',
      align: 'center'
    }).setOrigin(0.5).setDepth(22);

    this.add.text(centerX, centerY, 'Это действие нельзя отменить.', {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#e8e8e0',
      align: 'center'
    }).setOrigin(0.5).setDepth(22);

    const yesBtn = this.add.text(centerX - 80, centerY + 60, 'Да, удалить', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#FFD700',
      backgroundColor: '#5a2d2d',
      padding: { x: 20, y: 10 }
    }).setOrigin(0.5).setDepth(22);
    yesBtn.setInteractive(new Phaser.Geom.Rectangle(-yesBtn.width / 2, -yesBtn.height / 2, yesBtn.width, yesBtn.height), Phaser.Geom.Rectangle.Contains);

    const noBtn = this.add.text(centerX + 80, centerY + 60, 'Отмена', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#e8e8e0',
      backgroundColor: '#2d2d5a',
      padding: { x: 20, y: 10 }
    }).setOrigin(0.5).setDepth(22);
    noBtn.setInteractive(new Phaser.Geom.Rectangle(-noBtn.width / 2, -noBtn.height / 2, noBtn.width, noBtn.height), Phaser.Geom.Rectangle.Contains);

    yesBtn.on('pointerdown', () => {
      deleteSave();
      this.scene.restart();
    });

    noBtn.on('pointerdown', () => {
      overlay.destroy();
      panel.destroy();
      yesBtn.destroy();
      noBtn.destroy();
    });
  }

  private startGame(newGameFlag: boolean): void {
    if (newGameFlag) {
      // Reset save
      deleteSave();
      this.scene.start('VillageScene', { playerState: createInitialPlayerState() });
      return;
    }

    // Continue existing save
    const loaded = loadPlayerState();
    if (loaded) {
      this.scene.start('VillageScene', { playerState: loaded });
    } else {
      this.scene.start('VillageScene', { playerState: createInitialPlayerState() });
    }
  }

  private createVersion(): void {
    this.add.text(this.scale.width - 20, this.scale.height - 20, `v${GAME_VERSION}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '12px',
      color: '#4a4a5a',
      align: 'right'
    }).setOrigin(1, 1).setDepth(10);
  }
}