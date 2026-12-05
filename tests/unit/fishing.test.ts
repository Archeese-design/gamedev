/** Юнит-тесты для логики вываживания */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  generateFishingZone,
  createFishingState,
  updateFishingState,
  attemptCatch,
  calculateFishingResult,
  FishingState,
  FishingZone,
} from '../../src/core/fishing';
import { FISH_TYPES, BOAT_UPGRADES } from '../../src/config/constants';

describe('fishing.ts', () => {
  const testFish = FISH_TYPES.small_fish;
  const hardFish = FISH_TYPES.large_fish;

  describe('generateFishingZone', () => {
    it('создаёт зону с валидными параметрами', () => {
      const zone = generateFishingZone(testFish, 0);
      expect(zone.center).toBeGreaterThanOrEqual(zone.halfWidth);
      expect(zone.center).toBeLessThanOrEqual(1 - zone.halfWidth);
      expect(zone.halfWidth).toBeGreaterThan(0);
      expect(zone.halfWidth).toBeLessThanOrEqual(0.4);
      expect(zone.pointerSpeed).toBeGreaterThan(0);
      expect([-1, 1]).toContain(zone.direction);
    });

    it('создаёт более узкую зону для сложной рыбы', () => {
      const easyZone = generateFishingZone(testFish, 0);
      const hardZone = generateFishingZone(hardFish, 0);
      expect(hardZone.halfWidth).toBeLessThanOrEqual(easyZone.halfWidth);
    });

    it('расширяет зону при улучшении сети', () => {
      const zoneLevel0 = generateFishingZone(hardFish, 0);
      const zoneLevel3 = generateFishingZone(hardFish, 3);
      expect(zoneLevel3.halfWidth).toBeGreaterThanOrEqual(zoneLevel0.halfWidth);
    });

    it('замедляет указатель при улучшении сети', () => {
      const zoneLevel0 = generateFishingZone(hardFish, 0);
      const zoneLevel3 = generateFishingZone(hardFish, 3);
      expect(zoneLevel3.pointerSpeed).toBeLessThanOrEqual(zoneLevel0.pointerSpeed);
    });
  });

  describe('createFishingState', () => {
    it('создаёт состояние с прогрессом 0', () => {
      const state = createFishingState(testFish, 0);
      expect(state.progress).toBe(0);
      expect(state.isComplete).toBe(false);
      expect(state.success).toBeNull();
      expect(state.pointerPosition).toBeGreaterThanOrEqual(0);
      expect(state.pointerPosition).toBeLessThanOrEqual(1);
    });

    it('создаёт зону соответствующую рыбе', () => {
      const easyState = createFishingState(testFish, 0);
      const hardState = createFishingState(hardFish, 0);
      // Сложная рыба должна иметь более узкую зону
      expect(hardState.zone.halfWidth).toBeLessThan(easyState.zone.halfWidth);
    });
  });

  describe('updateFishingState', () => {
    it('двигает указатель влево при вводе -1', () => {
      const state = createFishingState(testFish, 0);
      const initialPos = state.pointerPosition;
      const newState = updateFishingState(state, 1, -1);
      expect(newState.pointerPosition).toBeLessThan(initialPos);
    });

    it('двигает указатель вправо при вводе 1', () => {
      const state = createFishingState(testFish, 0);
      const initialPos = state.pointerPosition;
      const newState = updateFishingState(state, 1, 1);
      expect(newState.pointerPosition).toBeGreaterThan(initialPos);
    });

    it('не выходит за границы 0-1', () => {
      const state: FishingState = {
        pointerPosition: 0,
        zone: { center: 0.5, halfWidth: 0.1, pointerSpeed: 0.5, direction: 1 },
        progress: 0,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 10, -1); // Большой шаг влево
      expect(newState.pointerPosition).toBe(0);
    });

    it('двигает зону и отражает её от границ', () => {
      const zone: FishingZone = {
        center: 0.95,
        halfWidth: 0.1,
        pointerSpeed: 0.5,
        direction: 1,
      };
      const state: FishingState = {
        pointerPosition: 0.5,
        zone,
        progress: 0,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 0);
      // Зона должна отразиться от правой границы
      expect(newState.zone.direction).toBe(-1);
      expect(newState.zone.center).toBeLessThanOrEqual(0.9);
    });

    it('увеличивает прогресс когда указатель в зоне', () => {
      const zone: FishingZone = {
        center: 0.5,
        halfWidth: 0.2,
        pointerSpeed: 0.1,
        direction: 1,
      };
      const state: FishingState = {
        pointerPosition: 0.5, // В центре зоны
        zone,
        progress: 0,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 0);
      expect(newState.progress).toBeGreaterThan(0);
    });

    it('не увеличивает прогресс когда указатель вне зоны', () => {
      const zone: FishingZone = {
        center: 0.5,
        halfWidth: 0.1,
        pointerSpeed: 0.1,
        direction: 1,
      };
      const state: FishingState = {
        pointerPosition: 0.1, // Далеко от зоны
        zone,
        progress: 0.5,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 0);
      expect(newState.progress).toBe(0.5); // Не изменился
    });

    it('завершает вываживание при прогрессе 1', () => {
      const zone: FishingZone = {
        center: 0.5,
        halfWidth: 0.2,
        pointerSpeed: 0.1,
        direction: 1,
      };
      const state: FishingState = {
        pointerPosition: 0.5,
        zone,
        progress: 0.99,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 0);
      expect(newState.isComplete).toBe(true);
      expect(newState.success).toBe(true); // Указатель в зоне
    });

    it('не увеличивает прогресс если указатель вне зоны', () => {
      const zone: FishingZone = {
        center: 0.5,
        halfWidth: 0.1,
        pointerSpeed: 0.1,
        direction: 1,
      };
      const state: FishingState = {
        pointerPosition: 0.1, // Вне зоны
        zone,
        progress: 0.5,
        isComplete: false,
        success: null,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 0);
      expect(newState.progress).toBe(0.5); // Прогресс не изменился
      expect(newState.isComplete).toBe(false);
      expect(newState.success).toBeNull();
    });

    it('не меняет состояние после завершения', () => {
      const state: FishingState = {
        pointerPosition: 0.5,
        zone: { center: 0.5, halfWidth: 0.2, pointerSpeed: 0.1, direction: 1 },
        progress: 1,
        isComplete: true,
        success: true,
        startTime: Date.now(),
      };
      const newState = updateFishingState(state, 1, 1);
      expect(newState).toEqual(state);
    });
  });

  describe('attemptCatch', () => {
    it('возвращает рыбу из правильной зоны', () => {
      let fish = attemptCatch('shallow', 0);
      let attempts = 0;
      while (!fish && attempts < 100) {
        fish = attemptCatch('shallow', 0);
        attempts += 1;
      }
      expect(fish).not.toBeNull();
      if (fish) {
        expect(FISH_TYPES[fish.id as keyof typeof FISH_TYPES]).toBeDefined();
        expect(ZONES.SHALLOW.fishTypes).toContain(fish.id);
      }
    });

    it('может вернуть null (рыба сорвалась)', () => {
      // Много попыток чтобы поймать null
      let gotNull = false;
      for (let i = 0; i < 50; i++) {
        if (attemptCatch('shallow', 0) === null) {
          gotNull = true;
          break;
        }
      }
      expect(gotNull).toBe(true);
    });

    it('увеличивает шанс уловки при улучшении сети', () => {
      let catches0 = 0;
      let catches3 = 0;
      const attempts = 100;

      for (let i = 0; i < attempts; i++) {
        if (attemptCatch('shallow', 0)) catches0++;
        if (attemptCatch('shallow', 3)) catches3++;
      }

      // С сетью 3 уровня шанс должен быть выше
      expect(catches3).toBeGreaterThanOrEqual(catches0);
    });
  });

  describe('calculateFishingResult', () => {
    it('возвращает успех при успешном завершении', () => {
      const state: FishingState = {
        pointerPosition: 0.5,
        zone: { center: 0.5, halfWidth: 0.2, pointerSpeed: 0.1, direction: 1 },
        progress: 1,
        isComplete: true,
        success: true,
        startTime: Date.now() - 5000,
      };
      const result = calculateFishingResult(state, testFish);
      expect(result.success).toBe(true);
      expect(result.fish).toBe(testFish);
      expect(result.timeTaken).toBeCloseTo(5, 0);
      expect(result.perfectCatch).toBe(true);
    });

    it('возвращает провал при неуспешном завершении', () => {
      const state: FishingState = {
        pointerPosition: 0.1,
        zone: { center: 0.5, halfWidth: 0.2, pointerSpeed: 0.1, direction: 1 },
        progress: 1,
        isComplete: true,
        success: false,
        startTime: Date.now() - 3000,
      };
      const result = calculateFishingResult(state, testFish);
      expect(result.success).toBe(false);
      expect(result.perfectCatch).toBe(false);
    });
  });
});

// Импорт для тестов
import { ZONES } from '../../src/config/constants';