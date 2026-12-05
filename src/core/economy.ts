/** Экономика: деньги, продажа улова, покупка улучшений */

import { BOAT_UPGRADES, BoatUpgradeId, FISH_TYPES, FishTypeId, ZONES, ZoneId, type UpgradeConfigId } from '../config/constants';

export interface CargoItem {
  fishType: FishTypeId;
  count: number;
  totalWeight: number;
  totalValue: number;
}

export interface EconomyState {
  money: number;
  cargo: CargoItem[];
  /** Общий вес в трюме */
  totalWeight: number;
  /** Максимальная вместимость трюма */
  maxCargoCapacity: number;
  /** Уровни улучшений */
  upgrades: Record<BoatUpgradeId, number>;
  /** Открытые зоны */
  unlockedZones: ZoneId[];
}

export interface UpgradeCost {
  canAfford: boolean;
  cost: number;
  nextLevel: number;
  maxLevel: number;
}

export interface SaleResult {
  moneyEarned: number;
  itemsSold: CargoItem[];
  questRewards: { money: number; reputation: number; items: string[] };
}

/**
 * Создаёт начальное экономическое состояние
 */
export function createEconomyState(): EconomyState {
  return {
    money: 100, // Стартовые деньги
    cargo: [],
    totalWeight: 0,
    maxCargoCapacity: 20,
    upgrades: {
      hull: 0,
      engine: 0,
      lantern: 0,
      net: 0,
    },
    unlockedZones: ['SHALLOW'],
  };
}

/**
 * Добавляет рыбу в трюм
 * @param state Текущее состояние
 * @param fishType Тип рыбы
 * @param count Количество (по умолчанию 1)
 * @returns Новое состояние или null если трюм полон
 */
export function addFishToCargo(
  state: EconomyState,
  fishType: FishTypeId,
  count: number = 1
): EconomyState | null {
  const fish = FISH_TYPES[fishType];
  const addedWeight = fish.weight * count;
  const addedValue = fish.basePrice * count;

  if (state.totalWeight + addedWeight > state.maxCargoCapacity) {
    return null; // Трюм полон
  }

  const newCargo = [...state.cargo];
  const existingIndex = newCargo.findIndex(item => item.fishType === fishType);

  if (existingIndex >= 0) {
    const existingItem = newCargo[existingIndex]!;
    newCargo[existingIndex] = {
      ...existingItem,
      count: existingItem.count + count,
      totalWeight: existingItem.totalWeight + addedWeight,
      totalValue: existingItem.totalValue + addedValue,
    };
  } else {
    newCargo.push({
      fishType,
      count,
      totalWeight: addedWeight,
      totalValue: addedValue,
    });
  }

  return {
    ...state,
    cargo: newCargo,
    totalWeight: state.totalWeight + addedWeight,
  };
}

/**
 * Продаёт весь улов и рассчитывает награды за заказы
 * @param state Текущее состояние
 * @param activeQuests Активные заказы
 * @returns Результат продажи и новое состояние
 */
export function sellCargo(
  state: EconomyState,
  activeQuests: Array<{ id: string; requirements: Record<string, unknown>; rewards: Record<string, unknown> }>
): { newState: EconomyState; result: SaleResult } {
  let moneyEarned = 0;
  const itemsSold = [...state.cargo];
  const questRewards = { money: 0, reputation: 0, items: [] as string[] };

  // Базовая продажа всего улова
  for (const item of state.cargo) {
    moneyEarned += item.totalValue;
  }

  // Проверка выполнения заказов (упрощённо)
  for (const quest of activeQuests) {
    if (quest.requirements.fishType && quest.requirements.amount) {
      const fishType = quest.requirements.fishType as FishTypeId;
      const requiredAmount = quest.requirements.amount as number;
      const cargoItem = state.cargo.find(c => c.fishType === fishType);

      if (cargoItem && cargoItem.count >= requiredAmount) {
        // Заказ выполнен
        questRewards.money += (quest.rewards.money as number) || 0;
        questRewards.reputation += (quest.rewards.reputation as number) || 0;
        if (quest.rewards.item) {
          questRewards.items.push(quest.rewards.item as string);
        }
      }
    }
  }

  moneyEarned += questRewards.money;

  const newState: EconomyState = {
    ...state,
    money: state.money + moneyEarned,
    cargo: [],
    totalWeight: 0,
  };

  return {
    newState,
    result: {
      moneyEarned,
      itemsSold,
      questRewards,
    },
  };
}

/**
 * Проверяет, можно ли купить улучшение
 * @param state Текущее состояние
 * @param upgradeId ID улучшения
 * @returns Информация о стоимости и доступности
 */
export function getUpgradeCost(state: EconomyState, upgradeId: BoatUpgradeId): UpgradeCost {
  const upgrade = BOAT_UPGRADES[upgradeId];
  const currentLevel = state.upgrades[upgradeId];
  const nextLevel = currentLevel + 1;

  if (nextLevel > upgrade.levels.length) {
    return {
      canAfford: false,
      cost: 0,
      nextLevel: currentLevel,
      maxLevel: upgrade.levels.length,
    };
  }

  const levelData = upgrade.levels[nextLevel - 1];
  if (!levelData) {
    return {
      canAfford: false,
      cost: 0,
      nextLevel: currentLevel,
      maxLevel: upgrade.levels.length,
    };
  }
  const cost = levelData.cost;

  return {
    canAfford: state.money >= cost,
    cost,
    nextLevel,
    maxLevel: upgrade.levels.length,
  };
}

/**
 * Покупает улучшение
 * @param state Текущее состояние
 * @param upgradeId ID улучшения
 * @returns Новое состояние или null если недостаточно денег
 */
export function buyUpgrade(state: EconomyState, upgradeId: BoatUpgradeId): EconomyState | null {
  const costInfo = getUpgradeCost(state, upgradeId);

  if (!costInfo.canAfford) return null;

  const newUpgrades = { ...state.upgrades };
  newUpgrades[upgradeId] = costInfo.nextLevel;

  // Обновляем вместимость трюма при улучшении корпуса
  let newMaxCargo = state.maxCargoCapacity;
  if (upgradeId === 'hull') {
    const hullLevel = BOAT_UPGRADES.hull.levels[costInfo.nextLevel - 1];
    if (hullLevel) {
      newMaxCargo = hullLevel.cargoCapacity;
    }
  }

  // Открываем новые зоны при улучшении корпуса
  let newUnlockedZones = [...state.unlockedZones];
  if (upgradeId === 'hull') {
    const hullLevel = BOAT_UPGRADES.hull.levels[costInfo.nextLevel - 1];
    if (hullLevel) {
      const maxZone = hullLevel.maxZone.toUpperCase() as ZoneId;
      const zoneOrder: ZoneId[] = ['SHALLOW', 'DEEP', 'FOG'];
      const maxIndex = zoneOrder.indexOf(maxZone);
      newUnlockedZones = zoneOrder.slice(0, maxIndex + 1);
    }
  }

  return {
    ...state,
    money: state.money - costInfo.cost,
    upgrades: newUpgrades,
    maxCargoCapacity: newMaxCargo,
    unlockedZones: newUnlockedZones,
  };
}

/**
 * Получает бонус длительности фонаря от улучшений
 * @param state Экономическое состояние
 * @returns Бонус в секундах
 */
export function getLanternDurationBonus(state: EconomyState): number {
  const lanternLevel = state.upgrades.lantern;
  if (lanternLevel === 0) return 0;
  const levelData = BOAT_UPGRADES.lantern.levels[lanternLevel - 1];
  return levelData!.durationBonus;
}

/**
 * Получает скорость лодки от улучшений
 * @param state Экономическое состояние
 * @returns Скорость в пикселях/секунду
 */
export function getBoatSpeed(state: EconomyState): number {
  const engineLevel = state.upgrades.engine;
  if (engineLevel === 0) return 120; // Базовая скорость
  const levelData = BOAT_UPGRADES.engine.levels[engineLevel - 1];
  return levelData!.speed;
}

/**
 * Получает радиус света фонаря
 * @param state Экономическое состояние
 * @returns Радиус в пикселях
 */
export function getLanternRadius(state: EconomyState): number {
  const lanternLevel = state.upgrades.lantern;
  if (lanternLevel === 0) return 200;
  const levelData = BOAT_UPGRADES.lantern.levels[lanternLevel - 1];
  return levelData!.radius;
}

/**
 * Получает уровень сети
 * @param state Экономическое состояние
 * @returns Уровень сети (0-3)
 */
export function getNetLevel(state: EconomyState): number {
  return state.upgrades.net;
}

/**
 * Теряет часть улова при гибели (свет погас)
 * @param state Текущее состояние
 * @param lossRatio Доля потерь (0-1, по умолчанию 0.5)
 * @returns Новое состояние с урезанным уловом
 */
export function loseCargoOnDeath(state: EconomyState, lossRatio: number = 0.5): EconomyState {
  const newCargo = state.cargo.map(item => {
    const lostCount = Math.floor(item.count * lossRatio);
    const keptCount = item.count - lostCount;
    const keptWeight = (item.totalWeight / item.count) * keptCount;
    const keptValue = (item.totalValue / item.count) * keptCount;

    return {
      ...item,
      count: keptCount,
      totalWeight: keptWeight,
      totalValue: keptValue,
    };
  }).filter(item => item.count > 0);

  const newTotalWeight = newCargo.reduce((sum, item) => sum + item.totalWeight, 0);

  return {
    ...state,
    cargo: newCargo,
    totalWeight: newTotalWeight,
  };
}