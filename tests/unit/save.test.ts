/** Юнит-тесты для сохранения/загрузки */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  saveGame,
  loadGame,
  deleteSave,
  hasSave,
  createNewGameSave,
  updateStats,
  addFoundNote,
  exportSave,
  importSave,
  GameSaveData,
} from '../../src/core/save';
import { GAME_CONFIG } from '../../src/config/constants';

// Мокаем localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(global, 'localStorage', { value: localStorageMock });

describe('save.ts', () => {
  beforeEach(() => {
    localStorageMock.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorageMock.clear();
  });

  describe('createNewGameSave', () => {
    it('создаёт валидное начальное сохранение', () => {
      const save = createNewGameSave();
      expect(save.version).toBe(1);
      expect(save.economy.money).toBe(100);
      expect(save.quests.reputation).toBe(0);
      expect(save.currentPhase).toBe('village');
      expect(save.foundNotes).toEqual([]);
      expect(save.stats.totalFishCaught).toBe(0);
    });
  });

  describe('saveGame и loadGame', () => {
    it('сохраняет и загружает данные', () => {
      const save = createNewGameSave();
      save.economy.money = 500;
      save.stats.totalFishCaught = 10;

      const saved = saveGame(save);
      expect(saved).toBe(true);

      const loaded = loadGame();
      expect(loaded).not.toBeNull();
      expect(loaded!.economy.money).toBe(500);
      expect(loaded!.stats.totalFishCaught).toBe(10);
    });

    it('обновляет timestamp при сохранении', () => {
      const save = createNewGameSave();
      const before = Date.now();
      saveGame(save);
      const loaded = loadGame();
      expect(loaded!.timestamp).toBeGreaterThanOrEqual(before);
    });

    it('возвращает null если сохранения нет', () => {
      const loaded = loadGame();
      expect(loaded).toBeNull();
    });

    it('hasSave возвращает true если сохранение есть', () => {
      expect(hasSave()).toBe(false);
      saveGame(createNewGameSave());
      expect(hasSave()).toBe(true);
    });
  });

  describe('deleteSave', () => {
    it('удаляет сохранение', () => {
      saveGame(createNewGameSave());
      expect(hasSave()).toBe(true);

      deleteSave();
      expect(hasSave()).toBe(false);
      expect(loadGame()).toBeNull();
    });
  });

  describe('updateStats', () => {
    it('обновляет статистику', () => {
      const save = createNewGameSave();
      const updated = updateStats(save, { totalFishCaught: 5, totalMoneyEarned: 1000 });

      expect(updated.stats.totalFishCaught).toBe(5);
      expect(updated.stats.totalMoneyEarned).toBe(1000);
      expect(updated.stats.deaths).toBe(0); // Не изменилось
    });

    it('не мутирует оригинал', () => {
      const save = createNewGameSave();
      const updated = updateStats(save, { totalFishCaught: 5 });
      expect(save.stats.totalFishCaught).toBe(0);
      expect(updated.stats.totalFishCaught).toBe(5);
    });
  });

  describe('addFoundNote', () => {
    it('добавляет новую записку', () => {
      const save = createNewGameSave();
      const updated = addFoundNote(save, 'note_1');

      expect(updated.foundNotes).toContain('note_1');
      expect(updated.foundNotes.length).toBe(1);
    });

    it('не добавляет дубликат', () => {
      let save = createNewGameSave();
      save = addFoundNote(save, 'note_1');
      save = addFoundNote(save, 'note_1');

      expect(save.foundNotes.length).toBe(1);
    });

    it('не мутирует оригинал', () => {
      const save = createNewGameSave();
      const updated = addFoundNote(save, 'note_1');
      expect(save.foundNotes.length).toBe(0);
      expect(updated.foundNotes.length).toBe(1);
    });
  });

  describe('exportSave и importSave', () => {
    it('экспортирует в JSON строку', () => {
      const save = createNewGameSave();
      save.economy.money = 999;

      const json = exportSave(save);
      expect(typeof json).toBe('string');

      const parsed = JSON.parse(json);
      expect(parsed.economy.money).toBe(999);
    });

    it('импортирует из валидной JSON строки', () => {
      const save = createNewGameSave();
      save.economy.money = 100; // Явно задаём значение
      const json = exportSave(save);

      const imported = importSave(json);
      expect(imported).not.toBeNull();
      expect(imported!.economy.money).toBe(100);
    });

    it('возвращает null для невалидного JSON', () => {
      const imported = importSave('not a json');
      expect(imported).toBeNull();
    });

    it('возвращает null для JSON с неправильной структурой', () => {
      const imported = importSave('{"invalid": true}');
      expect(imported).toBeNull();
    });
  });

  describe('миграция сохранений', () => {
    it('мигрирует старую версию', () => {
      const oldSave: GameSaveData = {
        ...createNewGameSave(),
        version: 0, // Старая версия
        economy: { ...createNewGameSave().economy, money: 777 },
      };
      localStorageMock.setItem(GAME_CONFIG.saveKey, JSON.stringify(oldSave));

      const loaded = loadGame();
      expect(loaded).not.toBeNull();
      expect(loaded!.version).toBe(1); // Обновлена до текущей
      expect(loaded!.economy.money).toBe(777); // Данные сохранены
    });
  });
});