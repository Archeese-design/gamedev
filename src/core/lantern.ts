/** Логика фонаря: таймер, расчёт времени возврата, состояния света */

import { LANTERN_CONFIG, GAME_CONFIG } from '../config/constants';

export interface LanternState {
  /** Оставшееся время в секундах */
  timeRemaining: number;
  /** Максимальное время горения */
  maxDuration: number;
  /** Включен ли фонарь */
  isLit: boolean;
  /** Состояние предупреждения (менее 30 сек) */
  isWarning: boolean;
  /** Критическое состояние (менее 10 сек, мерцание) */
  isCritical: boolean;
  /** Погас ли фонарь полностью */
  isExtinguished: boolean;
}

export interface ReturnCalculation {
  /** Расстояние до причала в пикселях */
  distanceToDock: number;
  /** Оценка времени возврата в секундах */
  estimatedReturnTime: number;
  /** Хватит ли света на обратный путь */
  canReturnSafely: boolean;
  /** Время запаса (отрицательное = не хватает) */
  timeMargin: number;
}

/**
 * Создаёт начальное состояние фонаря
 * @param durationBonus Бонус к длительности от улучшений (секунды)
 * @returns Начальное состояние фонаря
 */
export function createLanternState(durationBonus: number = 0): LanternState {
  // Случайная длительность в диапазоне 3-5 минут + бонус
  const baseDuration = Math.random() * (LANTERN_CONFIG.BASE_DURATION_MAX - LANTERN_CONFIG.BASE_DURATION_MIN)
    + LANTERN_CONFIG.BASE_DURATION_MIN;
  const maxDuration = baseDuration + durationBonus;

  return {
    timeRemaining: maxDuration,
    maxDuration,
    isLit: true,
    isWarning: false,
    isCritical: false,
    isExtinguished: false,
  };
}

/**
 * Обновляет состояние фонаря на каждый кадр
 * @param state Текущее состояние
 * @param deltaTime Время кадра в секундах
 * @returns Новое состояние
 */
export function updateLanternState(state: LanternState, deltaTime: number): LanternState {
  if (!state.isLit || state.isExtinguished) {
    return { ...state, isExtinguished: true };
  }

  const newTimeRemaining = Math.max(0, state.timeRemaining - deltaTime);
  const isWarning = newTimeRemaining <= LANTERN_CONFIG.WARNING_TIME && newTimeRemaining > LANTERN_CONFIG.CRITICAL_TIME;
  const isCritical = newTimeRemaining <= LANTERN_CONFIG.CRITICAL_TIME && newTimeRemaining > 0;
  const isExtinguished = newTimeRemaining <= 0;

  return {
    ...state,
    timeRemaining: newTimeRemaining,
    isWarning,
    isCritical,
    isExtinguished,
    isLit: !isExtinguished,
  };
}

/**
 * Рассчитывает время возврата на причал и безопасность пути
 * @param boatX Текущая X лодки
 * @param boatY Текущая Y лодки
 * @param boatSpeed Скорость лодки (пикселей в секунду)
 * @param lanternTimeRemaining Оставшееся время фонаря
 * @returns Расчёт возврата
 */
export function calculateReturn(
  boatX: number,
  boatY: number,
  boatSpeed: number,
  lanternTimeRemaining: number
): ReturnCalculation {
  const dockX = GAME_CONFIG.dockPosition.x;
  const dockY = GAME_CONFIG.dockPosition.y;

  const dx = dockX - boatX;
  const dy = dockY - boatY;
  const distanceToDock = Math.sqrt(dx * dx + dy * dy);

  // Время возврата = расстояние / скорость (с небольшим запасом на маневры)
  const estimatedReturnTime = (distanceToDock / boatSpeed) * 1.2;

  const canReturnSafely = estimatedReturnTime <= lanternTimeRemaining;
  const timeMargin = lanternTimeRemaining - estimatedReturnTime;

  return {
    distanceToDock,
    estimatedReturnTime,
    canReturnSafely,
    timeMargin,
  };
}

/**
 * Получает коэффициент интенсивности света (0-1) для шейдера
 * @param state Состояние фонаря
 * @returns Коэффициент яркости/радиуса
 */
export function getLightIntensity(state: LanternState): number {
  if (state.isExtinguished) return 0;

  const ratio = state.timeRemaining / state.maxDuration;

  // При критическом времени добавляем мерцание
  if (state.isCritical) {
    // Мерцание: синусоида с высокой частотой
    const flicker = Math.sin(Date.now() * 0.015) * 0.15 + 0.85;
    return ratio * flicker;
  }

  return ratio;
}

/**
 * Проверяет, можно ли безопасно находиться в данной зоне
 * @param zoneDangerLevel Уровень опасности зоны (0-2)
 * @param lanternState Состояние фонаря
 * @returns true если безопасно
 */
export function isZoneSafe(zoneDangerLevel: number, lanternState: LanternState): boolean {
  if (lanternState.isExtinguished) return false;
  // В зоне опасности 2 (Туман) свет должен быть выше 20%
  if (zoneDangerLevel >= 2 && getLightIntensity(lanternState) < 0.2) return false;
  return true;
}