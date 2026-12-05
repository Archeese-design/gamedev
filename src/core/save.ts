/** Сохранение и загрузка прогресса в localStorage */

import { GAME_CONFIG } from '../config/constants';
import { EconomyState } from './economy';
import { QuestState } from './quests';
import { LanternState } from './lantern';

export interface GameSaveData {
  version: number;
  timestamp: number;
  // Экономика
  economy: EconomyState;
  // Задания
  quests: QuestState;
  // Фонарь (сохраняется только при выходе в море)
  lantern?: LanternState;
  // Позиция лодки
  boatPosition: { x: number; y: number };
  // Текущая сцена/фаза
  currentPhase: 'village' | 'sea' | 'journal' | 'menu';
  // Текущая зона в море
  currentZone?: string;
  // Найденные записки
  foundNotes: string[];
  // Статистика
  stats: {
    totalFishCaught: number;
    totalMoneyEarned: number;
    totalTrips: number;
    deaths: number;
    perfectCatches: number;
  };
}

const DEFAULT_SAVE: GameSaveData = {
  version: 1,
  timestamp: Date.now(),
  economy: {
    money: 100,
    cargo: [],
    totalWeight: 0,
    maxCargoCapacity: 20,
    upgrades: { hull: 0, engine: 0, lantern: 0, net: 0 },
    unlockedZones: ['SHALLOW'],
  },
  quests: {
    activeQuests: [],
    completedQuests: [],
    reputation: 0,
    availableQuests: ['deliver_fish', 'find_lost_item', 'catch_rare'],
  },
  boatPosition: { x: 512, y: 650 },
  currentPhase: 'village',
  foundNotes: [],
  stats: {
    totalFishCaught: 0,
    totalMoneyEarned: 0,
    totalTrips: 0,
    deaths: 0,
    perfectCatches: 0,
  },
};

/**
 * Сохраняет игру в localStorage
 * @param data Данные для сохранения
 * @returns true если успешно
 */
export function saveGame(data: GameSaveData): boolean {
  try {
    const serialized = JSON.stringify({
      ...data,
      timestamp: Date.now(),
    });
    localStorage.setItem(GAME_CONFIG.saveKey, serialized);
    return true;
  } catch (error) {
    console.error('Failed to save game:', error);
    return false;
  }
}

/**
 * Загружает игру из localStorage
 * @returns Данные сохранения или null если нет сохранения
 */
export function loadGame(): GameSaveData | null {
  try {
    const serialized = localStorage.getItem(GAME_CONFIG.saveKey);
    if (!serialized) return null;

    const data = JSON.parse(serialized) as GameSaveData;

    // Проверка версии и миграция при необходимости
    if (data.version !== DEFAULT_SAVE.version) {
      return migrateSave(data);
    }

    // Валидация структуры
    if (!validateSave(data)) {
      console.warn('Invalid save data, using default');
      return null;
    }

    return data;
  } catch (error) {
    console.error('Failed to load game:', error);
    return null;
  }
}

/**
 * Удаляет сохранение
 */
export function deleteSave(): boolean {
  try {
    localStorage.removeItem(GAME_CONFIG.saveKey);
    return true;
  } catch (error) {
    console.error('Failed to delete save:', error);
    return false;
  }
}

/**
 * Проверяет, есть ли сохранение
 */
export function hasSave(): boolean {
  return localStorage.getItem(GAME_CONFIG.saveKey) !== null;
}

/**
 * Валидирует структуру сохранения
 */
function validateSave(data: unknown): data is GameSaveData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;

  return (
    typeof d.version === 'number' &&
    typeof d.timestamp === 'number' &&
    typeof d.economy === 'object' &&
    typeof d.quests === 'object' &&
    typeof d.boatPosition === 'object' &&
    typeof d.currentPhase === 'string' &&
    Array.isArray(d.foundNotes) &&
    typeof d.stats === 'object'
  );
}

/**
 * Мигрирует старое сохранение к новой версии
 */
function migrateSave(data: GameSaveData): GameSaveData {
  // В будущем здесь будет логика миграции между версиями
  console.log(`Migrating save from version ${data.version} to ${DEFAULT_SAVE.version}`);
  return {
    ...DEFAULT_SAVE,
    ...data,
    version: DEFAULT_SAVE.version,
  };
}

/**
 * Создаёт начальное сохранение для новой игры (глубокая копия)
 */
export function createNewGameSave(): GameSaveData {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

/**
 * Обновляет статистику
 */
export function updateStats(
  save: GameSaveData,
  updates: Partial<GameSaveData['stats']>
): GameSaveData {
  return {
    ...save,
    stats: {
      ...save.stats,
      ...updates,
    },
  };
}

/**
 * Добавляет найденную записку
 */
export function addFoundNote(save: GameSaveData, noteId: string): GameSaveData {
  if (save.foundNotes.includes(noteId)) return save;

  return {
    ...save,
    foundNotes: [...save.foundNotes, noteId],
  };
}

/**
 * Экспортирует сохранение в файл (для бэкапа)
 */
export function exportSave(data: GameSaveData): string {
  return JSON.stringify(data, null, 2);
}

/**
 * Импортирует сохранение из строки
 */
export function importSave(jsonString: string): GameSaveData | null {
  try {
    const data = JSON.parse(jsonString);
    if (validateSave(data)) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}