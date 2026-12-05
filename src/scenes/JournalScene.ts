// JournalScene - note reading UI and discovery progress
import { Scene } from 'phaser';
import {
  createInitialPlayerState,
  getNotesDisplayData,
  getUndiscoveredCount,
  getDiscoveryProgress,
  type NoteDisplayData,
  type PlayerState
} from '@core/player';
import { NOTES } from '@config/constants';

export class JournalScene extends Scene {
  private notesData: NoteDisplayData[] = [];
  private selectedNote: NoteDisplayData | null = null;
  private loadedState: PlayerState | null = null;

  init(data: { playerState?: PlayerState }): void {
    this.loadedState = data?.playerState ?? null;
  }
  private listX = 40;
  private listW = 340;
  private noteListContainer!: Phaser.GameObjects.Container;
  private detailPanel!: Phaser.GameObjects.Container;
  private progressBar!: Phaser.GameObjects.Rectangle;
  private progressText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'JournalScene' });
  }

  create(): void {
    this.notesData = getNotesDisplayData(this.loadedState || createInitialPlayerState());

    // Background
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a12).setOrigin(0).setDepth(0);

    // Title
    const centerX = this.scale.width / 2;
    this.add.text(centerX, 60, 'ЖУРНАЛ ЗАПИСОК', {
      fontFamily: 'Georgia, serif',
      fontSize: '34px',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(10);

    // Progress header
    const total = Object.keys(NOTES).length;
    const discovered = this.notesData.filter(n => n.discovered).length;
    const pct = Math.round((discovered / total) * 100);

    this.add.text(40, 120, 'Прогресс:', {
      fontFamily: 'Georgia, serif', fontSize: '18px', color: '#8a8a9a'
    }).setDepth(10);

    const progressBg = this.add.rectangle(130, 122, 260, 16, 0x1a1a2a).setOrigin(0, 0.5).setDepth(8);
    progressBg.setStrokeStyle(1, 0x3a3a4a);
    this.progressBar = this.add.rectangle(130, 122, Math.max(0, 260 * (pct / 100)), 16, 0xFFD700).setOrigin(0, 0.5).setDepth(9);

    this.progressText = this.add.text(400, 122, `${pct}% (${discovered}/${total})`, {
      fontFamily: 'Georgia, serif', fontSize: '16px', color: '#e8e8e0'
    }).setOrigin(0, 0.5).setDepth(10);

    // Notes list (left panel)
    const listHeader = this.add.text(this.listX, 160, 'ЗАПИСЬ', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#FFD700'
    }).setDepth(10);

    this.noteListContainer = this.add.container(this.listX, 190).setDepth(10);

    // Detail panel (right side) - initially empty
    this.detailPanel = this.add.container(this.scale.width - 380, 190).setDepth(10);

    // Build note list
    this.buildNoteList();

    // Back button
    const backBtn = this.createButton(
      centerX, this.scale.height - 70, 260, 50,
      'НАЗАД', 0x2d2d5a, () => {
        this.scene.start('MenuScene');
      }
    );

    // Subtle fog particles
    this.createFogParticles();
  }

  private buildNoteList(): void {
    this.noteListContainer.removeAll(true);

    const total = Object.keys(NOTES).length;
    let y = 0;
    const rowH = 78;

    for (const note of this.notesData) {
      const discovered = note.discovered;

      const row = this.add.container(0, y).setDepth(11);
      row.setSize(this.listW - 20, rowH);

      const bg = this.add.rectangle(0, 0, this.listW - 20, rowH, discovered ? 0x1a1a2a : 0x101018, discovered ? 0.85 : 0.6);
      bg.setOrigin(0, 0);
      bg.setStrokeStyle(1, discovered ? 0x3a3a4a : 0x22222a);
      row.add(bg);

      // Discovery marker
      const marker = this.add.circle(14, rowH / 2, 8, discovered ? 0x00ff88 : 0x444455, 1);
      row.add(marker);

      // Title
      const title = this.add.text(34, 10, note.title, {
        fontFamily: 'Georgia, serif', fontSize: '15px',
        color: discovered ? '#e8e8e0' : '#555566',
        stroke: '#000000', strokeThickness: 1
      }).setDepth(12);
      row.add(title);

      // Location tag
      const loc = this.add.text(34, 44, `Место: ${this.localeName(note.location)}`, {
        fontFamily: 'Georgia, serif', fontSize: '11px', color: '#6a6a7a'
      }).setDepth(12);
      row.add(loc);

      // Snippet of text
      const snippet = note.text.replace(/"/g, '').slice(0, 60) + (note.text.length > 60 ? '...' : '');
      const snippetText = this.add.text(this.listW - 140, rowH / 2, snippet, {
        fontFamily: 'Georgia, serif', fontSize: '11px', color: discovered ? '#8a8a9a' : '#444455'
      }).setOrigin(1, 0.5).setDepth(12);
      row.add(snippetText);

      // Click to read (only discovered)
      if (discovered) {
        row.setInteractive(new Phaser.Geom.Rectangle(0, 0, this.listW - 20, rowH), Phaser.Geom.Rectangle.Contains);
        row.on('pointerover', () => {
          bg.setFillStyle(0x2a2a40, 0.9);
        });
        row.on('pointerout', () => {
          bg.setFillStyle(discovered ? 0x1a1a2a : 0x101018, 0.85);
        });
        row.on('pointerdown', () => {
          this.showNoteDetail(note);
        });
      } else {
        const locked = this.add.text(this.listW - 40, rowH / 2, '🔒', {
          fontFamily: 'Georgia, serif', fontSize: '16px'
        }).setOrigin(1, 0.5).setDepth(12);
        row.add(locked);
      }

      this.noteListContainer.add(row);
      y += rowH + 8;
    }

    // If all discovered, show completion message
    if (this.notesData.every(n => n.discovered)) {
      this.add.text(this.scale.width / 2, this.scale.height - 140, 'Все записки найдены. Тайна открыта.', {
        fontFamily: 'Georgia, serif', fontSize: '16px', color: '#00ff88'
      }).setOrigin(0.5).setDepth(10);
    }
  }

  private showNoteDetail(note: NoteDisplayData): void {
    this.selectedNote = note;
    this.detailPanel.removeAll(true);

    const panelW = 320;
    const panelH = 420;

    const panel = this.add.rectangle(panelW / 2, panelH / 2, panelW, panelH, 0x1a1a2a, 0.96);
    panel.setOrigin(0.5);
    panel.setStrokeStyle(2, 0xFFD700);
    this.detailPanel.add(panel);

    // Title
    this.add.text(panelW / 2, 30, note.title, {
      fontFamily: 'Georgia, serif', fontSize: '22px', color: '#FFD700', align: 'center'
    }).setOrigin(0.5, 0).setDepth(12);

    // Divider
    this.add.rectangle(panelW / 2, 64, panelW - 40, 2, 0x3a3a4a).setOrigin(0.5).setDepth(11);

    // Text body
    const text = this.add.text(panelW / 2, 84, note.text, {
      fontFamily: 'Georgia, serif', fontSize: '14px', color: '#e8e8e0', align: 'left', wordWrap: { width: panelW - 60 }
    }).setOrigin(0.5, 0).setDepth(12);
    text.setLineSpacing(6);

    // Location
    this.add.text(panelW / 2, panelH - 70, `Место находки: ${this.localeName(note.location)}`, {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#8a8a9a'
    }).setOrigin(0.5).setDepth(12);

    // Discovery status
    const status = this.add.text(panelW / 2, panelH - 44, note.discovered ? 'Прочитано' : 'Запечатано', {
      fontFamily: 'Georgia, serif', fontSize: '12px', color: note.discovered ? '#00ff88' : '#ff3344'
    }).setOrigin(0.5).setDepth(12);
  }

  private localeName(location: string): string {
    const map: Record<string, string> = {
      shallow: 'Мелководье',
      deep: 'Большая вода',
      fog: 'Туман',
      village: 'Деревня'
    };
    return map[location] || location;
  }

  private createButton(
    x: number, y: number, width: number, height: number,
    text: string, color: number, callback: () => void
  ): Phaser.GameObjects.Container {
    const container = this.add.container(x, y).setDepth(12);
    container.setSize(width, height);
    container.setInteractive(new Phaser.Geom.Rectangle(-width / 2, -height / 2, width, height), Phaser.Geom.Rectangle.Contains);

    const bg = this.add.graphics();
    bg.fillStyle(color, 0.85);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
    bg.lineStyle(2, 0xFFD700, 0.5);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
    container.add(bg);

    const label = this.add.text(0, 0, text, {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#e8e8e0', align: 'center'
    }).setOrigin(0.5).setDepth(13);
    container.add(label);

    container.on('pointerover', () => {
      bg.clear();
      bg.fillStyle(color, 1);
      bg.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
      bg.lineStyle(2, 0xFFD700, 1);
      bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
      label.setColor('#FFD700');
    });
    container.on('pointerout', () => {
      bg.clear();
      bg.fillStyle(color, 0.85);
      bg.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
      bg.lineStyle(2, 0xFFD700, 0.5);
      bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
      label.setColor('#e8e8e0');
    });
    container.on('pointerdown', () => {
      this.tweens.add({ targets: container, scale: 0.96, duration: 50, yoyo: true, onComplete: callback });
    });

    return container;
  }

  private createFogParticles(): void {
    const particles = this.add.particles(0, 0, 'particle_fog', {
      x: { min: 0, max: this.scale.width },
      y: { min: 0, max: this.scale.height },
      lifespan: { min: 12000, max: 24000 },
      speedX: { min: -3, max: 3 },
      speedY: { min: -2, max: 2 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 0.08, end: 0 },
      quantity: 1,
      frequency: 400,
      blendMode: 'ADD'
    });
    particles.setDepth(1);
  }
}
