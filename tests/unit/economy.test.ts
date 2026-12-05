/** Юнит-тесты для экономики */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createEconomyState,
  addFishToCargo,
  sellCargo,
  getUpgradeCost,
  buyUpgrade,
  getLanternDurationBonus,
  getBoatSpeed,
  getLanternRadius,
  getNetLevel,
  loseCargoOnDeath,
  EconomyState,
} from '../../src/core/economy';
import { FISH_TYPES, BOAT_UPGRADES } from '../../src/config/constants';

describe('economy.ts', () => {
  let state: EconomyState;

  beforeEach(() => {
    state = createEconomyState();
  });

  describe('createEconomyState', () => {
    it('создаёт начальное состояние с базовыми деньгами', () => {
      expect(state.money).toBe(100);
      expect(state.cargo).toEqual([]);
      expect(state.totalWeight).toBe(0);
      expect(state.maxCargoCapacity).toBe(20);
      expect(state.upgrades.hull).toBe(0);
      expect(state.unlockedZones).toEqual(['SHALLOW']);
    });
  });

  describe('addFishToCargo', () => {
    it('добавляет рыбу в пустой трюм', () => {
      const newState = addFishToCargo(state, 'small_fish', 1);
      expect(newState).not.toBeNull();
      if (newState) {
        expect(newState.cargo.length).toBe(1);
        const cargo0 = newState.cargo[0]!;
        expect(cargo0.fishType).toBe('small_fish');
        expect(cargo0.count).toBe(1);
        expect(newState.totalWeight).toBe(FISH_TYPES.small_fish.weight);
      }
    });

    it('увеличивает счётчик при добавлении той же рыбы', () => {
      let newState = addFishToCargo(state, 'small_fish', 1);
      expect(newState).not.toBeNull();
      if (newState) {
        newState = addFishToCargo(newState, 'small_fish', 2);
        expect(newState).not.toBeNull();
        if (newState) {
          expect(newState.cargo[0]!.count).toBe(3);
        }
      }
    });

    it('возвращает null если трюм полон', () => {
      // small_fish весит 1, вместимость 20
      let newState: typeof state | null = state;
      for (let i = 0; i < 20; i++) {
        if (newState) newState = addFishToCargo(newState, 'small_fish', 1);
      }
      // Следующая рыба не поместится
      const result = newState ? addFishToCargo(newState, 'small_fish', 1) : null;
      expect(result).toBeNull();
    });

    it('считает вес и стоимость правильно', () => {
      const newState = addFishToCargo(state, 'crab', 3);
      expect(newState).not.toBeNull();
      if (newState) {
        expect(newState.totalWeight).toBe(FISH_TYPES.crab.weight * 3);
        const cargo0 = newState.cargo[0]!;
        expect(cargo0.totalValue).toBe(FISH_TYPES.crab.basePrice * 3);
      }
    });
  });

  describe('sellCargo', () => {
    it('продаёт весь улов и очищает трюм', () => {
      let newState = addFishToCargo(state, 'small_fish', 5);
      newState = addFishToCargo(newState!, 'crab', 2);

      const { newState: afterSale, result } = sellCargo(newState!, []);

      expect(afterSale.cargo).toEqual([]);
      expect(afterSale.totalWeight).toBe(0);
      expect(result.moneyEarned).toBe(
        FISH_TYPES.small_fish.basePrice * 5 + FISH_TYPES.crab.basePrice * 2
      );
      expect(afterSale.money).toBe(state.money + result.moneyEarned);
    });

    it('начисляет награды за выполненные заказы', () => {
      let newState = addFishToCargo(state, 'small_fish', 10);
      const activeQuests = [{
        id: 'q1',
        requirements: { fishType: 'small_fish', amount: 5 },
        rewards: { money: 100, reputation: 10 },
      }];

      const { newState: afterSale, result } = sellCargo(newState!, activeQuests);

      expect(result.questRewards.money).toBe(100);
      expect(result.questRewards.reputation).toBe(10);
      expect(afterSale.money).toBe(state.money + result.moneyEarned);
    });

    it('не даёт награду если улова недостаточно', () => {
      let newState = addFishToCargo(state, 'small_fish', 3); // Нужно 5
      const activeQuests = [{
        id: 'q1',
        requirements: { fishType: 'small_fish', amount: 5 },
        rewards: { money: 100, reputation: 10 },
      }];

      const { result } = sellCargo(newState!, activeQuests);
      expect(result.questRewards.money).toBe(0);
    });
  });

  describe('getUpgradeCost', () => {
    it('возвращает стоимость следующего уровня', () => {
      const cost = getUpgradeCost(state, 'hull');
      expect(cost.nextLevel).toBe(1);
      expect(cost.cost).toBe(BOAT_UPGRADES.hull.levels[0].cost);
      expect(cost.canAfford).toBe(true); // 100 монет, стоит 100
    });

    it('возвращает canAfford=false если денег мало', () => {
      const poorState: EconomyState = { ...state, money: 50 };
      const cost = getUpgradeCost(poorState, 'engine'); // Стоит 150
      expect(cost.canAfford).toBe(false);
    });

    it('возвращает maxLevel на максимальном уровне', () => {
      const maxState: EconomyState = { ...state, upgrades: { ...state.upgrades, hull: 3 } };
      const cost = getUpgradeCost(maxState, 'hull');
      expect(cost.nextLevel).toBe(3);
      expect(cost.maxLevel).toBe(3);
      expect(cost.canAfford).toBe(false);
    });
  });

  describe('buyUpgrade', () => {
    it('покупает улучшение и списывает деньги', () => {
      const newState = buyUpgrade(state, 'hull');
      expect(newState).not.toBeNull();
      expect(newState!.money).toBe(state.money - 100);
      expect(newState!.upgrades.hull).toBe(1);
    });

    it('возвращает null если недостаточно денег', () => {
      const poorState: EconomyState = { ...state, money: 50 };
      const result = buyUpgrade(poorState, 'engine');
      expect(result).toBeNull();
    });

    it('увеличивает вместимость трюма при улучшении корпуса', () => {
      const newState = buyUpgrade(state, 'hull');
      expect(newState!.maxCargoCapacity).toBe(BOAT_UPGRADES.hull.levels[0].cargoCapacity);
    });

    it('открывает новые зоны при улучшении корпуса', () => {
      // Уровень 2 корпуса открывает deep
      let newState = buyUpgrade(state, 'hull'); // level 1, cost 100
      expect(newState).not.toBeNull();
      // Добавляем денег для следующего уровня
      newState = { ...newState!, money: 300 };
      newState = buyUpgrade(newState!, 'hull'); // level 2, cost 300
      expect(newState).not.toBeNull();
      expect(newState!.unlockedZones).toContain('DEEP');
      expect(newState!.unlockedZones).not.toContain('FOG');

      // Уровень 3 открывает fog
      newState = { ...newState!, money: 800 };
      newState = buyUpgrade(newState!, 'hull'); // level 3, cost 800
      expect(newState).not.toBeNull();
      expect(newState!.unlockedZones).toContain('FOG');
    });

    it('не позволяет купить выше максимального уровня', () => {
      const maxState: EconomyState = { ...state, upgrades: { ...state.upgrades, net: 3 }, money: 10000 };
      const result = buyUpgrade(maxState, 'net');
      expect(result).toBeNull();
    });
  });

  describe('getters для бонусов', () => {
    it('getLanternDurationBonus возвращает бонус от уровня фонаря', () => {
      expect(getLanternDurationBonus(state)).toBe(0);
      const s1 = { ...state, upgrades: { ...state.upgrades, lantern: 1 } };
      expect(getLanternDurationBonus(s1)).toBe(BOAT_UPGRADES.lantern.levels[0].durationBonus);
      const s2 = { ...state, upgrades: { ...state.upgrades, lantern: 2 } };
      expect(getLanternDurationBonus(s2)).toBe(BOAT_UPGRADES.lantern.levels[1].durationBonus);
    });

    it('getBoatSpeed возвращает скорость от уровня двигателя', () => {
      expect(getBoatSpeed(state)).toBe(120); // Базовая
      const s1 = { ...state, upgrades: { ...state.upgrades, engine: 1 } };
      expect(getBoatSpeed(s1)).toBe(BOAT_UPGRADES.engine.levels[0].speed);
    });

    it('getLanternRadius возвращает радиус от уровня фонаря', () => {
      expect(getLanternRadius(state)).toBe(200); // Базовый
      const s1 = { ...state, upgrades: { ...state.upgrades, lantern: 1 } };
      expect(getLanternRadius(s1)).toBe(BOAT_UPGRADES.lantern.levels[0].radius);
    });

    it('getNetLevel возвращает уровень сети', () => {
      expect(getNetLevel(state)).toBe(0);
      const s1 = { ...state, upgrades: { ...state.upgrades, net: 2 } };
      expect(getNetLevel(s1)).toBe(2);
    });
  });

  describe('loseCargoOnDeath', () => {
    it('теряет половину улова по умолчанию', () => {
      let newState = addFishToCargo(state, 'small_fish', 10);
      newState = addFishToCargo(newState!, 'crab', 4);

      const afterDeath = loseCargoOnDeath(newState!);

      const smallFish = afterDeath.cargo.find(c => c.fishType === 'small_fish');
      const crab = afterDeath.cargo.find(c => c.fishType === 'crab');
      expect(smallFish?.count).toBe(5);
      expect(crab?.count).toBe(2);
    });

    it('использует заданный коэффициент потерь', () => {
      let newState = addFishToCargo(state, 'small_fish', 10);
      const afterDeath = loseCargoOnDeath(newState!, 0.3); // 30% потерь
      expect(afterDeath.cargo[0]?.count).toBe(7);
    });

    it('удаляет предметы если потеряно всё количество', () => {
      let newState = addFishToCargo(state, 'small_fish', 1);
      const afterDeath = loseCargoOnDeath(newState!, 1.0); // 100% потерь
      expect(afterDeath.cargo.length).toBe(0);
    });
  });
});