// VillageScene - day phase hub: shop, quests, journal, hold, upgrades
import { Scene } from 'phaser';
import {
  createInitialPlayerState,
  canPurchaseUpgrade,
  purchaseUpgrade,
  sellAllFish,
  startQuest,
  completeQuest,
  checkAndDiscoverNotes,
  checkNoteDiscovery,
  addVillageQuest,
  consumeEquippedTackle,
  getHoldFillRatio,
  getQuestDisplayData,
  getNotesData,
  getNotesProgress,
  getLanternDurationBonusMs,
  getBoatSpeedPx,
  getLanternRadiusPx,
  type PlayerState,
  type NoteDisplayData,
  type QuestDisplayData,
  savePlayerState,
} from '@core/player';
import {
  UPGRADE_CONFIG,
  FISH_CONFIG,
  NOTES,
} from '@config/constants';

interface VillageSceneData {
  playerState: PlayerState;
}

export class VillageScene extends Scene {
  private playerState!: PlayerState;
  private currentTab: 'shop' | 'quests' | 'hold' | 'journal' = 'shop';
  private shopSubTab: 'boat' | 'tackle' = 'boat';

  // UI elements
  private moneyText!: Phaser.GameObjects.Text;
  private repText!: Phaser.GameObjects.Text;
  private lanternText!: Phaser.GameObjects.Text;
  private holdText!: Phaser.GameObjects.Text;
  private dayText!: Phaser.GameObjects.Text;

  // Containers for each tab
  private shopContainer!: Phaser.GameObjects.Container;
  private questsContainer!: Phaser.GameObjects.Container;
  private holdContainer!: Phaser.GameObjects.Container;
  private journalContainer!: Phaser.GameObjects.Container;

  // Tab buttons
  private tabButtons: Map<string, Phaser.GameObjects.Container> = new Map();
  private tabUnderline!: Phaser.GameObjects.Rectangle;

  // Upgrade cards
  private upgradeCards: Phaser.GameObjects.Container[] = [];
  private tackleCards: Phaser.GameObjects.Container[] = [];

  // Quest cards
  private questCards: Phaser.GameObjects.Container[] = [];

  // Hold items
  private holdItems: Phaser.GameObjects.Container[] = [];

  // Night transition
  private setSailButton!: Phaser.GameObjects.Container;

  constructor() {
    super({ key: 'VillageScene' });
  }

  init(data: VillageSceneData): void {
    this.playerState = data?.playerState || createInitialPlayerState();
  }

  create(): void {
    this.createBackground();
    this.createHUD();
    this.createTabBar();
    this.createShopContent();
    this.createQuestsContent();
    this.createHoldContent();
    this.createJournalContent();
    this.createSetSailButton();
    this.showTab(this.currentTab);

    // Auto-save on entering village
    savePlayerState(this.playerState);

    // Auto-generate a village quest when visiting
    this.playerState = addVillageQuest(this.playerState);
    savePlayerState(this.playerState);
  }

  private createBackground(): void {
    // Dark dock background
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x0a0a12).setOrigin(0);

    // Dock planks
    const dock = this.add.graphics();
    dock.fillStyle(0x1a1a2a, 1);
    dock.fillRect(0, this.scale.height - 120, this.scale.width, 120);
    dock.fillStyle(0x2d2d3a, 1);
    for (let x = 0; x < this.scale.width; x += 40) {
      dock.fillRect(x, this.scale.height - 120, 32, 120);
    }
    dock.setDepth(0);

    // Water reflection
    const water = this.add.graphics();
    water.fillStyle(0x050508, 0.6);
    water.fillRect(0, this.scale.height - 60, this.scale.width, 60);
    water.setDepth(0);

    // Title
    this.add.text(this.scale.width / 2, 40, 'Деревня', {
      fontFamily: 'Georgia, serif',
      fontSize: '32px',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(10);

    // Subtitle
    this.add.text(this.scale.width / 2, 75, 'Пристань — подготовьтесь к выходу в море', {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#8a8a9a',
      align: 'center'
    }).setOrigin(0.5).setDepth(10);
  }

  private createHUD(): void {
    const x = 20;
    let y = 15;

    // Money
    this.moneyText = this.add.text(x, y, `Деньги: ${this.playerState.economy.money}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#FFD700'
    }).setDepth(10);
    y += 24;

    // Reputation (from quests)
    this.repText = this.add.text(x, y, `Репутация: ${this.playerState.quests.reputation || 0}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#00FFFF'
    }).setDepth(10);
    y += 24;

    // Lantern oil
    const lanternBonus = getLanternDurationBonusMs(this.playerState);
    this.lanternText = this.add.text(x, y, `Масло фонаря: +${Math.round(lanternBonus / 60000)} мин`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#FF8C00'
    }).setDepth(10);
    y += 24;

    // Hold
    const holdRatio = getHoldFillRatio(this.playerState);
    this.holdText = this.add.text(x, y, `Трюм: ${Math.round(holdRatio * 100)}%`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#e8e8e0'
    }).setDepth(10);
    y += 24;

    // Day counter
    this.dayText = this.add.text(x, y, `Ночей survived: ${this.playerState.stats.totalNightsSurvived}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#e8e8e0'
    }).setDepth(10);
  }

  private updateHUD(): void {
    this.moneyText.setText(`Деньги: ${this.playerState.economy.money}`);
    this.repText.setText(`Репутация: ${this.playerState.quests.reputation || 0}`);
    const lanternBonus = getLanternDurationBonusMs(this.playerState);
    this.lanternText.setText(`Масло фонаря: +${Math.round(lanternBonus / 60000)} мин`);
    const holdRatio = getHoldFillRatio(this.playerState);
    this.holdText.setText(`Трюм: ${Math.round(holdRatio * 100)}%`);
    this.dayText.setText(`Ночей survived: ${this.playerState.stats.totalNightsSurvived}`);
  }

  private createTabBar(): void {
    const tabs = [
      { key: 'shop', label: 'Магазин', x: 180 },
      { key: 'quests', label: 'Заказы', x: 300 },
      { key: 'hold', label: 'Трюм', x: 400 },
      { key: 'journal', label: 'Журнал', x: 480 }
    ];

    const barY = 120;
    const barHeight = 40;

    // Tab background
    this.add.rectangle(0, barY, this.scale.width, barHeight, 0x1a1a2a, 0.8).setOrigin(0, 0).setDepth(5);

    tabs.forEach(tab => {
      const btn = this.createTabButton(tab.x, barY, barHeight, tab.label, tab.key);
      this.tabButtons.set(tab.key, btn);
    });

    // Underline indicator (separate field, not stored in the Map)
    const tabX = tabs.find(t => t.key === this.currentTab)?.x ?? 180;
    this.tabUnderline = this.add.rectangle(tabX, barY + barHeight - 2, 100, 3, 0xFFD700).setOrigin(0, 0).setDepth(6);
  }

  private createTabButton(
    x: number, y: number, height: number, label: string, key: string
  ): Phaser.GameObjects.Container {
    const container = this.add.container(x, y).setDepth(6);
    const width = 100;

    const bg = this.add.rectangle(0, 0, width, height, 0x2d2d3a, 0).setOrigin(0, 0);
    container.add(bg);

    const text = this.add.text(0, height / 2, label, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: key === this.currentTab ? '#FFD700' : '#8a8a9a'
    }).setOrigin(0, 0.5).setDepth(7);
    container.add(text);

    container.setSize(width, height);
    container.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);

    container.on('pointerover', () => {
      bg.setFillStyle(0x3d3d4a, 0.5);
      text.setColor('#e8e8e0');
    });

    container.on('pointerout', () => {
      bg.setFillStyle(0x2d2d3a, 0);
      text.setColor(key === this.currentTab ? '#FFD700' : '#8a8a9a');
    });

    container.on('pointerdown', () => {
      this.switchTab(key as 'shop' | 'quests' | 'hold' | 'journal');
    });

    return container;
  }

  private switchTab(tab: 'shop' | 'quests' | 'hold' | 'journal'): void {
    if (this.currentTab === tab) return;

    this.currentTab = tab;

    // Update tab button colors
    this.tabButtons.forEach((btn, key) => {
      const text = btn.list[1] as Phaser.GameObjects.Text;
      text.setColor(key === tab ? '#FFD700' : '#8a8a9a');
    });

    // Move underline
    const tabX = tab === 'shop' ? 180 : tab === 'quests' ? 300 : tab === 'hold' ? 400 : 480;
    this.tweens.add({
      targets: this.tabUnderline,
      x: tabX,
      duration: 200
    });

    this.showTab(tab);
  }

  private showTab(tab: 'shop' | 'quests' | 'hold' | 'journal'): void {
    this.shopContainer.setVisible(tab === 'shop');
    this.questsContainer.setVisible(tab === 'quests');
    this.holdContainer.setVisible(tab === 'hold');
    this.journalContainer.setVisible(tab === 'journal');
  }

  private createShopContent(): void {
    this.shopContainer = this.add.container(0, 170).setDepth(5);
    this.shopContainer.setVisible(this.currentTab === 'shop');

    // Shop sub-tabs
    const boatBtn = this.createShopSubTab(20, 0, 'Лодка', 'boat');
    const tackleBtn = this.createShopSubTab(140, 0, 'Снасти', 'tackle');
    this.shopContainer.add([boatBtn, tackleBtn]);

    // Boat upgrades list
    this.createBoatUpgradeCards();

    // Tackle upgrades list
    this.createTackleUpgradeCards();

    // Sub-tab switch handlers
    (boatBtn.list[0] as Phaser.GameObjects.Container).on('pointerdown', () => {
      this.shopSubTab = 'boat';
      this.refreshShop();
    });
    (tackleBtn.list[0] as Phaser.GameObjects.Container).on('pointerdown', () => {
      this.shopSubTab = 'tackle';
      this.refreshShop();
    });
  }

  private createShopSubTab(x: number, y: number, label: string, key: 'boat' | 'tackle'): Phaser.GameObjects.Container {
    const container = this.add.container(x, y).setDepth(6);
    const width = 110;
    const height = 35;

    const bg = this.add.rectangle(0, 0, width, height, this.shopSubTab === key ? 0x3d3d4a : 0x2d2d3a, 0.8)
      .setOrigin(0, 0);
    container.add(bg);

    const text = this.add.text(width / 2, height / 2, label, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: this.shopSubTab === key ? '#FFD700' : '#e8e8e0'
    }).setOrigin(0.5).setDepth(7);
    container.add(text);

    container.setSize(width, height);
    container.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);

    return container;
  }

  private createBoatUpgradeCards(): void {
    const boatUpgrades = Object.values(UPGRADE_CONFIG).filter(u => u.type === 'boat');

    let y = 50;
    for (const upgrade of boatUpgrades) {
      const card = this.createUpgradeCard(20, y, upgrade, 'boat');
      this.shopContainer.add(card);
      this.upgradeCards.push(card);
      y += 110;
    }
  }

  private createTackleUpgradeCards(): void {
    const tackleUpgrades = Object.values(UPGRADE_CONFIG).filter(u => u.type === 'tackle');

    let y = 50;
    for (const upgrade of tackleUpgrades) {
      const card = this.createUpgradeCard(20, y, upgrade, 'tackle');
      this.shopContainer.add(card);
      this.tackleCards.push(card);
      y += 110;
    }
  }

  private createUpgradeCard(
    x: number, y: number,
    upgrade: (typeof UPGRADE_CONFIG)[keyof typeof UPGRADE_CONFIG],
    type: 'boat' | 'tackle'
  ): Phaser.GameObjects.Container {
    const card = this.add.container(x, y).setDepth(6);
    const width = 560;
    const height = 100;

    // Card background
    const bg = this.add.rectangle(0, 0, width, height, 0x1a1a2a, 0.9).setOrigin(0, 0);
    bg.setStrokeStyle(1, 0x3a3a4a);
    card.add(bg);

    // Check if owned - based on economy upgrades
    let isOwned = false;
    const parts = upgrade.id.split('_');
    const level = parts[1] ? parseInt(parts[1], 10) : 0;
    if (type === 'boat') {
      if (upgrade.id.startsWith('hull_')) {
        isOwned = this.playerState.economy.upgrades.hull >= level;
      } else if (upgrade.id.startsWith('engine_')) {
        isOwned = this.playerState.economy.upgrades.engine >= level;
      } else if (upgrade.id.startsWith('lantern_')) {
        isOwned = this.playerState.economy.upgrades.lantern >= level;
      }
    } else {
      if (upgrade.id.startsWith('net_')) {
        isOwned = this.playerState.economy.upgrades.net >= level;
      }
    }

    // Check if can purchase
    const canPurchase = canPurchaseUpgrade(this.playerState, upgrade.id);

    // Border color based on affordability
    const canAfford = this.playerState.economy.money >= upgrade.cost;
    if (isOwned) {
      bg.setStrokeStyle(2, 0x00ff88);
    } else if (canPurchase && canAfford) {
      bg.setStrokeStyle(2, 0xFFD700);
    } else {
      bg.setStrokeStyle(1, 0x3a3a4a);
    }

    // Upgrade name
    const nameText = this.add.text(10, 8, upgrade.name, {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: isOwned ? '#00ff88' : (canPurchase && canAfford ? '#FFD700' : '#8a8a9a')
    }).setDepth(7);
    card.add(nameText);

    // Description (word-wrapped so it cannot overflow into the purchase button)
    const descText = this.add.text(10, 28, upgrade.description, {
      fontFamily: 'Georgia, serif',
      fontSize: '13px',
      color: '#8a8a9a',
      wordWrap: { width: 320 }
    }).setDepth(7);
    card.add(descText);
    // Cost and level
    const costText = this.add.text(10, 62, `Стоимость: ${upgrade.cost}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: canAfford ? '#e8e8e0' : '#ff3344'
    }).setDepth(7);
    card.add(costText);

    const levelText = this.add.text(150, 62, `Уровень ${upgrade.level}`, {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#8a8a9a'
    }).setDepth(7);
    card.add(levelText);

    // Effect text
    const effect = upgrade.effect;
    let effectText = '';
    if ('hull' in effect && effect.hull) effectText += `Корпус: ${effect.hull} `;
    if ('speed' in effect && effect.speed) effectText += `Скорость: ${effect.speed} `;
    if ('capacity' in effect && effect.capacity) effectText += `Трюм: ${effect.capacity} `;
    if ('lanternDurationBonus' in effect && effect.lanternDurationBonus) {
      effectText += `Фонарь: +${Math.round(effect.lanternDurationBonus / 60000)} мин `;
    }
    if ('zoneSizeBonus' in effect && effect.zoneSizeBonus) {
      effectText += `Зона ловли: +${Math.round(effect.zoneSizeBonus * 100)}% `;
    }
    if ('pointerSpeedReduction' in effect && effect.pointerSpeedReduction) {
      effectText += `Скорость указателя: -${Math.round(effect.pointerSpeedReduction * 100)}% `;
    }
    if ('rareFishChanceBonus' in effect && effect.rareFishChanceBonus) {
      effectText += `Редкая рыба: +${Math.round(effect.rareFishChanceBonus * 100)}% `;
    }

    const effectLabel = this.add.text(10, 84, effectText, {
      fontFamily: 'Georgia, serif',
      fontSize: '12px',
      color: '#6a6a7a',
      wordWrap: { width: 320 }
    }).setDepth(7);
    card.add(effectLabel);

    // Purchase button — hit area matches the visual button exactly (no extra padding,
    // so clicks land on the text/background, not beside the card)
    const padX = 15;
    const padY = 8;
    const btnText = isOwned ? 'Куплено' : (canPurchase && canAfford ? 'Купить' : 'Недоступно');
    const btnColor = isOwned ? 0x00ff88 : (canPurchase && canAfford ? 0xFFD700 : 0x3d3d4a);
    const btn = this.add.text(width - 110, height / 2, btnText, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#000000',
      backgroundColor: `#${btnColor.toString(16).padStart(6, '0')}`,
      padding: { x: padX, y: padY }
    }).setOrigin(1, 0.5).setDepth(7);
    const hitW = btn.width;
    const hitH = btn.height;
    btn.setInteractive(new Phaser.Geom.Rectangle(-hitW, -hitH / 2, hitW, hitH), Phaser.Geom.Rectangle.Contains);
    card.add(btn);

    if (canPurchase && canAfford && !isOwned) {
      btn.on('pointerdown', () => {
        this.purchaseUpgrade(upgrade.id);
      });
      btn.on('pointerover', () => btn.setScale(1.05));
      btn.on('pointerout', () => btn.setScale(1));
    }

    return card;
  }

  private purchaseUpgrade(upgradeId: string): void {
    const result = purchaseUpgrade(this.playerState, upgradeId);
    if (result) {
      this.playerState = result;
      savePlayerState(this.playerState);
      this.updateHUD();
      this.refreshShop();
    } else {
      this.showFloatingText('Не удалось купить', this.scale.width / 2, this.scale.height - 100, 0xff3344);
    }
  }

  private refreshShop(): void {
    // Clear existing cards
    this.upgradeCards.forEach(c => c.destroy());
    this.tackleCards.forEach(c => c.destroy());
    this.upgradeCards = [];
    this.tackleCards = [];

    // Recreate
    this.createBoatUpgradeCards();
    this.createTackleUpgradeCards();

    // Update sub-tab visibility
    const boatVisible = this.shopSubTab === 'boat';
    this.upgradeCards.forEach(c => c.setVisible(boatVisible));
    this.tackleCards.forEach(c => c.setVisible(!boatVisible));

    // Offset y for visible cards
    const visibleCards = boatVisible ? this.upgradeCards : this.tackleCards;
    let y = 50;
    visibleCards.forEach(c => {
      c.setPosition(20, y);
      y += 110;
    });
  }

  private createQuestsContent(): void {
    this.questsContainer = this.add.container(0, 170).setDepth(5);
    this.questsContainer.setVisible(false);

    const title = this.add.text(0, 0, 'Доступные заказы', {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#FFD700'
    }).setDepth(6);
    this.questsContainer.add(title);

    this.refreshQuests();
  }

  private refreshQuests(): void {
    // Clear existing quest cards
    this.questCards.forEach(c => c.destroy());
    this.questCards = [];

    const quests = getQuestDisplayData(this.playerState);
    let y = 40;

    for (const quest of quests) {
      const card = this.createQuestCard(20, y, quest);
      this.questsContainer.add(card);
      this.questCards.push(card);
      y += 95;
    }

    if (quests.length === 0) {
      const empty = this.add.text(20, 40, 'Нет доступных заказов сейчас.', {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        color: '#8a8a9a'
      }).setDepth(6);
      this.questsContainer.add(empty);
      this.questCards.push(empty as unknown as Phaser.GameObjects.Container);
    }
  }

  private createQuestCard(
    x: number, y: number,
    quest: QuestDisplayData
  ): Phaser.GameObjects.Container {
    const card = this.add.container(x, y).setDepth(6);
    const width = 560;
    const height = 90;

    const bg = this.add.rectangle(0, 0, width, height, 0x1a1a2a, 0.9).setOrigin(0, 0);
    bg.setStrokeStyle(1, quest.completed ? 0x00FFFF : 0x3a3a4a);
    card.add(bg);

    // Title
    const nameText = this.add.text(10, 8, quest.title, {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: quest.completed ? '#00FFFF' : '#FFD700'
    }).setDepth(7);
    card.add(nameText);

    // Description / progress
    const descText = this.add.text(10, 30, quest.description, {
      fontFamily: 'Georgia, serif',
      fontSize: '13px',
      color: '#e8e8e0'
    }).setDepth(7);
    card.add(descText);

    // Progress
    const progressText = this.add.text(10, 50, this.getQuestProgressText(quest), {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: quest.completed ? '#00ff88' : '#e8e8e0'
    }).setDepth(7);
    card.add(progressText);

    // Reward
    const rewardText = this.add.text(width - 10, 70, `Награда: ${quest.rewards.money} 💰 +${quest.rewards.reputation} ⭐`, {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#FFD700',
      align: 'right'
    }).setOrigin(1, 0.5).setDepth(7);
    card.add(rewardText);

    // Action button
    if (quest.completed && !quest.claimed) {
      const qPadX = 12;
      const qPadY = 6;
      const completeBtn = this.add.text(width - 110, 35, 'Завершить', {
        fontFamily: 'Georgia, serif',
        fontSize: '14px',
        color: '#000000',
        backgroundColor: '#00ff88',
        padding: { x: qPadX, y: qPadY }
      }).setOrigin(1, 0.5).setDepth(7);
      const qHitW = completeBtn.width + qPadX * 2;
      const qHitH = completeBtn.height + qPadY * 2;
      completeBtn.setInteractive(new Phaser.Geom.Rectangle(-qHitW, -qHitH / 2, qHitW, qHitH), Phaser.Geom.Rectangle.Contains);
      card.add(completeBtn);
      completeBtn.on('pointerdown', () => {
        this.completeQuest(quest.id);
      });
    } else if (!quest.completed && !quest.claimed) {
      const qPadX = 12;
      const qPadY = 6;
      const startBtn = this.add.text(width - 110, 35, 'Взять', {
        fontFamily: 'Georgia, serif',
        fontSize: '14px',
        color: '#000000',
        backgroundColor: '#FFD700',
        padding: { x: qPadX, y: qPadY }
      }).setOrigin(1, 0.5).setDepth(7);
      const qHitW = startBtn.width + qPadX * 2;
      const qHitH = startBtn.height + qPadY * 2;
      startBtn.setInteractive(new Phaser.Geom.Rectangle(-qHitW, -qHitH / 2, qHitW, qHitH), Phaser.Geom.Rectangle.Contains);
      card.add(startBtn);
      startBtn.on('pointerdown', () => {
        this.startQuest(quest.id);
      });
    }

    return card;
  }

  private getQuestProgressText(quest: QuestDisplayData): string {
    if (quest.completed) return '✓ Выполнено';
    if (quest.progress > 0) {
      return `${quest.progress} / ${quest.target} — ${quest.description}`;
    }
    return 'Доступно';
  }

  private startQuest(questId: string): void {
    const newState = startQuest(this.playerState, questId);
    this.playerState = newState;
    savePlayerState(this.playerState);
    this.refreshQuests();
  }

  private completeQuest(questId: string): void {
    const result = completeQuest(this.playerState, questId);
    if (result) {
      this.playerState = result.newState;
      savePlayerState(this.playerState);
      // Quest completed in the village → note discovery (quest_complete trigger)
      const newlyDiscoveredVillage = checkNoteDiscovery(this.playerState, { type: 'quest_complete' });
      this.playerState = checkAndDiscoverNotes(this.playerState, { type: 'quest_complete' });
      savePlayerState(this.playerState);
      this.showNoteDiscoveryFeedback(newlyDiscoveredVillage, this.scale.width / 2, this.scale.height - 140);
      this.updateHUD();
      this.refreshQuests();
      this.showFloatingText(`Задание выполнено! +${result.rewards.money} 💰`, this.scale.width / 2, this.scale.height - 100, 0x00ff88);
    }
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

  private createHoldContent(): void {
    this.holdContainer = this.add.container(0, 170).setDepth(5);
    this.holdContainer.setVisible(false);

    const title = this.add.text(0, 0, 'Трюм', {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#FFD700'
    }).setDepth(6);
    this.holdContainer.add(title);

    const sellBtn = this.add.text(500, 5, 'Продать всё', {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#000000',
      backgroundColor: '#FFD700',
      padding: { x: 15, y: 8 }
    }).setOrigin(1, 0).setDepth(6);
    sellBtn.setInteractive(new Phaser.Geom.Rectangle(-sellBtn.width, 0, sellBtn.width, sellBtn.height), Phaser.Geom.Rectangle.Contains);
    sellBtn.on('pointerdown', () => {
      this.sellAllHold();
    });
    this.holdContainer.add(sellBtn);

    this.refreshHold();
  }

  private refreshHold(): void {
    // Clear existing items (keep title and sell button)
    this.holdItems.forEach(c => c.destroy());
    this.holdItems = [];

    let y = 40;
    const cargo = this.playerState.economy.cargo;

    if (cargo.length === 0) {
      const empty = this.add.text(20, y, 'Трюм пуст.', {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        color: '#8a8a9a'
      }).setDepth(6);
      this.holdContainer.add(empty);
      this.holdItems.push(empty as unknown as Phaser.GameObjects.Container);
      return;
    }

    for (const item of cargo) {
      const fish = FISH_CONFIG[item.fishType];
      const card = this.add.container(20, y).setDepth(6);
      const width = 540;
      const height = 50;

      const bg = this.add.rectangle(0, 0, width, height, 0x1a1a2a, 0.8).setOrigin(0, 0);
      card.add(bg);

      const nameText = this.add.text(10, 10, `${fish.name} ×${item.count}`, {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        color: '#e8e8e0'
      }).setDepth(7);
      card.add(nameText);

      const priceText = this.add.text(10, 30, `Вес: ${item.totalWeight} — ${Math.floor(item.totalValue / item.count)} 💰 за шт`, {
        fontFamily: 'Georgia, serif',
        fontSize: '13px',
        color: '#8a8a9a'
      }).setDepth(7);
      card.add(priceText);

      const totalText = this.add.text(width - 10, height / 2, `${item.totalValue} 💰`, {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        color: '#FFD700',
        align: 'right'
      }).setOrigin(1, 0.5).setDepth(7);
      card.add(totalText);

      this.holdContainer.add(card);
      this.holdItems.push(card);
      y += 60;
    }
  }

  private sellAllHold(): void {
    if (this.playerState.economy.cargo.length === 0) {
      this.showFloatingText('Нет ничего для продажи', this.scale.width / 2, this.scale.height - 100, 0xff3344);
      return;
    }

    const result = sellAllFish(this.playerState);
    this.playerState = result.newState;
    savePlayerState(this.playerState);
    this.updateHUD();
    this.refreshHold();
    this.showFloatingText(`Продано на ${result.moneyEarned} 💰`, this.scale.width / 2, this.scale.height - 100, 0x00ff88);
  }

  private createJournalContent(): void {
    this.journalContainer = this.add.container(0, 170).setDepth(5);
    this.journalContainer.setVisible(false);

    const title = this.add.text(0, 0, 'Журнал записок', {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#FFD700'
    }).setDepth(6);
    this.journalContainer.add(title);

    const progress = getNotesProgress(this.playerState);
    const progText = this.add.text(0, 35, `Открыто: ${Math.round(progress * 100)}%`, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#8a8a9a'
    }).setDepth(6);
    this.journalContainer.add(progText);

    this.refreshJournal();
  }

  private refreshJournal(): void {
    const notes = getNotesData(this.playerState);
    let y = 70;

    for (const note of notes) {
      const card = this.add.container(20, y).setDepth(6);
      const width = 560;
      const height = 70;

      const bg = this.add.rectangle(0, 0, width, height, note.discovered ? 0x1a1a2a : 0x0a0a12, 0.9).setOrigin(0, 0);
      bg.setStrokeStyle(1, note.discovered ? 0x3a3a4a : 0x2d2d3a);
      card.add(bg);

      const titleText = this.add.text(10, 8, note.title, {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        color: note.discovered ? '#e8e8e0' : '#3a3a4a'
      }).setDepth(7);
      card.add(titleText);

      const textPreview = note.discovered
        ? note.text.substring(0, 80) + (note.text.length > 80 ? '...' : '')
        : '???';
      const textLabel = this.add.text(10, 30, textPreview, {
        fontFamily: 'Georgia, serif',
        fontSize: '13px',
        color: note.discovered ? '#8a8a9a' : '#3a3a4a'
      }).setDepth(7);
      card.add(textLabel);

      const locText = this.add.text(10, 50, `Место: ${note.location}`, {
        fontFamily: 'Georgia, serif',
        fontSize: '12px',
        color: note.discovered ? '#6a6a7a' : '#3a3a4a'
      }).setDepth(7);
      card.add(locText);

      if (note.discovered) {
        card.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);
        card.on('pointerdown', () => {
          this.showNoteDetail(note);
        });
      }

      this.journalContainer.add(card);
      y += 80;
    }
  }

  private showNoteDetail(note: NoteDisplayData): void {
    // Create detail overlay
    const overlay = this.add.rectangle(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, 0x000000, 0.85).setDepth(30);
    const panel = this.add.rectangle(this.scale.width / 2, this.scale.height / 2, 500, 300, 0x1a1a2a, 0.95).setDepth(31);
    panel.setStrokeStyle(2, 0xFFD700);

    const title = this.add.text(this.scale.width / 2, this.scale.height / 2 - 100, note.title, {
      fontFamily: 'Georgia, serif',
      fontSize: '24px',
      color: '#FFD700',
      align: 'center'
    }).setOrigin(0.5).setDepth(32);

    const text = this.add.text(this.scale.width / 2, this.scale.height / 2 - 20, note.text, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: '#e8e8e0',
      align: 'center',
      wordWrap: { width: 440 }
    }).setOrigin(0.5).setDepth(32);

    const closeBtn = this.add.text(this.scale.width / 2, this.scale.height / 2 + 110, 'Закрыть', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#000000',
      backgroundColor: '#FFD700',
      padding: { x: 25, y: 10 }
    }).setOrigin(0.5).setDepth(32);
    closeBtn.setInteractive(new Phaser.Geom.Rectangle(-closeBtn.width / 2, -closeBtn.height / 2, closeBtn.width, closeBtn.height), Phaser.Geom.Rectangle.Contains);

    const dismiss = () => {
      overlay.destroy();
      panel.destroy();
      title.destroy();
      text.destroy();
      closeBtn.destroy();
    };

    closeBtn.on('pointerdown', dismiss);
    overlay.on('pointerdown', dismiss);
  }

  private createSetSailButton(): void {
    this.setSailButton = this.add.container(this.scale.width - 180, this.scale.height - 80).setDepth(10);

    const btnBg = this.add.rectangle(0, 0, 160, 50, 0x5a2d2d).setOrigin(0.5, 0.5);
    btnBg.setStrokeStyle(2, 0xFFD700);
    this.setSailButton.add(btnBg);

    const btnText = this.add.text(0, 0, 'В МОРЕ', {
      fontFamily: 'Georgia, serif',
      fontSize: '20px',
      color: '#FFD700'
    }).setOrigin(0.5).setDepth(11);
    this.setSailButton.add(btnText);

    this.setSailButton.setSize(160, 50);
    this.setSailButton.setInteractive(new Phaser.Geom.Rectangle(-80, -25, 160, 50), Phaser.Geom.Rectangle.Contains);

    this.setSailButton.on('pointerover', () => {
      btnBg.setFillStyle(0x6a3d3d);
      btnText.setColor('#FFFFFF');
      this.tweens.add({ targets: this.setSailButton, scale: 1.05, duration: 100 });
    });

    this.setSailButton.on('pointerout', () => {
      btnBg.setFillStyle(0x5a2d2d);
      btnText.setColor('#FFD700');
      this.tweens.add({ targets: this.setSailButton, scale: 1, duration: 100 });
    });

    this.setSailButton.on('pointerdown', () => {
      this.setSail();
    });
  }

  private setSail(): void {
    // Consume equipped tackle at start of night (returns modifiers for NightScene)
    consumeEquippedTackle(this.playerState);

    // Save before night
    savePlayerState(this.playerState);

    // Transition to night scene
    this.scene.start('NightScene', { playerState: this.playerState });
  }

  private showFloatingText(text: string, x: number, y: number, color: number): void {
    const float = this.add.text(x, y, text, {
      fontFamily: 'Georgia, serif',
      fontSize: '16px',
      color: `#${color.toString(16).padStart(6, '0')}`
    }).setOrigin(0.5).setDepth(20);

    this.tweens.add({
      targets: float,
      y: y - 40,
      alpha: 0,
      duration: 1500,
      onComplete: () => float.destroy()
    });
  }
}