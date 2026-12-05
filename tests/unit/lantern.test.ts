/** Юнит-тесты для логики фонаря */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createLanternState,
  updateLanternState,
  calculateReturn,
  getLightIntensity,
  isZoneSafe,
  LanternState,
} from '../../src/core/lantern';
import { LANTERN_CONFIG, GAME_CONFIG } from '../../src/config/constants';

describe('lantern.ts', () => {
  describe('createLanternState', () => {
    it('создаёт состояние с временем в диапазоне 3-5 минут', () => {
      const state = createLanternState();
      expect(state.timeRemaining).toBeGreaterThanOrEqual(LANTERN_CONFIG.BASE_DURATION_MIN);
      expect(state.timeRemaining).toBeLessThanOrEqual(LANTERN_CONFIG.BASE_DURATION_MAX);
      expect(state.maxDuration).toBe(state.timeRemaining);
      expect(state.isLit).toBe(true);
      expect(state.isExtinguished).toBe(false);
    });

    it('добавляет бонус длительности от улучшений', () => {
      const state = createLanternState(60); // +1 минута
      expect(state.maxDuration).toBeGreaterThanOrEqual(LANTERN_CONFIG.BASE_DURATION_MIN + 60);
    });

    it('имеет правильные начальные флаги', () => {
      const state = createLanternState();
      expect(state.isWarning).toBe(false);
      expect(state.isCritical).toBe(false);
      expect(state.isExtinguished).toBe(false);
    });
  });

  describe('updateLanternState', () => {
    it('уменьшает время на дельту', () => {
      const state = createLanternState();
      const initialTime = state.timeRemaining;
      const newState = updateLanternState(state, 10);
      expect(newState.timeRemaining).toBe(initialTime - 10);
    });

    it('не уходит ниже нуля', () => {
      const state: LanternState = {
        timeRemaining: 5,
        maxDuration: 100,
        isLit: true,
        isWarning: false,
        isCritical: false,
        isExtinguished: false,
      };
      const newState = updateLanternState(state, 10);
      expect(newState.timeRemaining).toBe(0);
      expect(newState.isExtinguished).toBe(true);
      expect(newState.isLit).toBe(false);
    });

    it('включает предупреждение за 30 секунд до конца', () => {
      const state: LanternState = {
        timeRemaining: LANTERN_CONFIG.WARNING_TIME + 1,
        maxDuration: 200,
        isLit: true,
        isWarning: false,
        isCritical: false,
        isExtinguished: false,
      };
      const newState = updateLanternState(state, 2);
      expect(newState.isWarning).toBe(true);
      expect(newState.isCritical).toBe(false);
    });

    it('включает критическое состояние за 10 секунд до конца', () => {
      const state: LanternState = {
        timeRemaining: LANTERN_CONFIG.CRITICAL_TIME + 1,
        maxDuration: 200,
        isLit: true,
        isWarning: true,
        isCritical: false,
        isExtinguished: false,
      };
      const newState = updateLanternState(state, 2);
      expect(newState.isCritical).toBe(true);
      expect(newState.isWarning).toBe(false);
    });

    it('погасает полностью при нуле', () => {
      const state: LanternState = {
        timeRemaining: 1,
        maxDuration: 200,
        isLit: true,
        isWarning: true,
        isCritical: true,
        isExtinguished: false,
      };
      const newState = updateLanternState(state, 2);
      expect(newState.isExtinguished).toBe(true);
      expect(newState.isLit).toBe(false);
    });

    it('не меняет состояние если уже погас', () => {
      const state: LanternState = {
        timeRemaining: 0,
        maxDuration: 200,
        isLit: false,
        isWarning: false,
        isCritical: false,
        isExtinguished: true,
      };
      const newState = updateLanternState(state, 10);
      expect(newState).toEqual(state);
    });
  });

  describe('calculateReturn', () => {
    it('рассчитывает расстояние до причала', () => {
      const result = calculateReturn(512, 650, 120, 100); // Стартовая позиция
      expect(result.distanceToDock).toBeCloseTo(50, 0); // 50 пикселей до причала
    });

    it('рассчитывает время возврата с запасом 1.2', () => {
      // Лодка в 600 пикселях от причала (512, 100), скорость 100 пикс/сек
      const result = calculateReturn(512, 100, 100, 100);
      expect(result.estimatedReturnTime).toBeCloseTo(7.2, 1); // 600/100*1.2 = 7.2
    });

    it('возвращает true если хватает времени', () => {
      const result = calculateReturn(512, 650, 120, 100); // Очень близко, много времени
      expect(result.canReturnSafely).toBe(true);
      expect(result.timeMargin).toBeGreaterThan(0);
    });

    it('возвращает false если не хватает времени', () => {
      const result = calculateReturn(0, 0, 100, 1); // Очень далеко, мало времени
      expect(result.canReturnSafely).toBe(false);
      expect(result.timeMargin).toBeLessThan(0);
    });
  });

  describe('getLightIntensity', () => {
    it('возвращает 1 при полном времени', () => {
      const state: LanternState = {
        timeRemaining: 100,
        maxDuration: 100,
        isLit: true,
        isWarning: false,
        isCritical: false,
        isExtinguished: false,
      };
      expect(getLightIntensity(state)).toBe(1);
    });

    it('возвращает 0.5 при половине времени', () => {
      const state: LanternState = {
        timeRemaining: 50,
        maxDuration: 100,
        isLit: true,
        isWarning: false,
        isCritical: false,
        isExtinguished: false,
      };
      expect(getLightIntensity(state)).toBeCloseTo(0.5, 1);
    });

    it('возвращает 0 при погасшем фонаре', () => {
      const state: LanternState = {
        timeRemaining: 0,
        maxDuration: 100,
        isLit: false,
        isWarning: false,
        isCritical: false,
        isExtinguished: true,
      };
      expect(getLightIntensity(state)).toBe(0);
    });

    it('добавляет мерцание в критическом состоянии', () => {
      const state: LanternState = {
        timeRemaining: 5,
        maxDuration: 100,
        isLit: true,
        isWarning: false,
        isCritical: true,
        isExtinguished: false,
      };
      const intensity = getLightIntensity(state);
      // Интенсивность должна быть в диапазоне 0.85 * ratio .. 1.0 * ratio
      expect(intensity).toBeGreaterThan(0.03); // 0.85 * 0.05
      expect(intensity).toBeLessThan(0.06);    // 1.0 * 0.05 (примерно)
    });
  });

  describe('isZoneSafe', () => {
    it('возвращает false если фонарь погас', () => {
      const state: LanternState = {
        timeRemaining: 0,
        maxDuration: 100,
        isLit: false,
        isWarning: false,
        isCritical: false,
        isExtinguished: true,
      };
      expect(isZoneSafe(0, state)).toBe(false);
    });

    it('возвращает true для безопасной зоны при горящем фонаре', () => {
      const state = createLanternState();
      expect(isZoneSafe(0, state)).toBe(true);
    });

    it('возвращает false для опасной зоны при слабом свете', () => {
      const state: LanternState = {
        timeRemaining: 10,
        maxDuration: 200,
        isLit: true,
        isWarning: false,
        isCritical: true,
        isExtinguished: false,
      };
      // Интенсивность ~ 10/200 * 0.85 = 0.0425 < 0.2
      expect(isZoneSafe(2, state)).toBe(false);
    });
  });
});