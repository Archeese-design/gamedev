/** Юнит-тесты для player.ts (покупка улучшений) */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createInitialPlayerState,
  canPurchaseUpgrade,
  purchaseUpgrade,
  resolveBaseUpgradeId,
  PlayerState,
} from '../../src/core/player';
import { UPGRADE_CONFIG } from '../../src/config/constants';

describe('player.ts', () => {
  let state: PlayerState;

  beforeEach(() => {
    state = createInitialPlayerState();
  });

  describe('resolveBaseUpgradeId', () => {
    it('превращает плоский id улучшения в базовый', () => {
      expect(resolveBaseUpgradeId('hull_1')).toBe('hull');
      expect(resolveBaseUpgradeId('engine_2')).toBe('engine');
      expect(resolveBaseUpgradeId('lantern_3')).toBe('lantern');
      expect(resolveBaseUpgradeId('net_1')).toBe('net');
    });
  });

  describe('canPurchaseUpgrade', () => {
    it('хватает денег на корпус I при стартовых 100', () => {
      expect(canPurchaseUpgrade(state, 'hull_1')).toBe(true);
    });

    it('фонарь I (200) недоступен при стартовых 100', () => {
      expect(canPurchaseUpgrade(state, 'lantern_1')).toBe(false);
    });

    it('распознаёт плоский id, а не только базовый', () => {
      const baseCost = UPGRADE_CONFIG.hull_1.cost;
      expect(canPurchaseUpgrade(state, 'hull_1')).toBe(state.economy.money >= baseCost);
    });
  });

  describe('purchaseUpgrade', () => {
    it('покупает корпус I: тратит деньги, улучшает корпус, сохраняет между состояниями', () => {
      const result = purchaseUpgrade(state, 'hull_1');
      expect(result).not.toBeNull();
      expect(result!.economy.money).toBe(0);
      expect(result!.economy.upgrades.hull).toBe(1);
      expect(result!.boatLevel).toBe(0); // hull_1 = уровень корпуса 0
    });

    it('покупка фонаря I за стартовые 100 не меняет состояние (стоит 200)', () => {
      const result = purchaseUpgrade(state, 'lantern_1');
      expect(result).toBeNull();
      expect(state.economy.money).toBe(100);
      expect(state.economy.upgrades.lantern).toBe(0);
    });

    it('после покупки hull_2 boatLevel становится 1 (покупается один уровень за вызов)', () => {
      const richState = { ...state, economy: { ...state.economy, money: 400 } };
      const result = purchaseUpgrade(richState, 'hull_2');
      expect(result).not.toBeNull();
      expect(result!.economy.upgrades.hull).toBe(1);
      expect(result!.economy.money).toBe(300); // 400 - 100 (первый уровень корпуса)
      expect(result!.boatLevel).toBe(1);
    });
  });
});
