/** Логика вываживания: зелёная зона, указатель, исход поклёвки */

import { FISH_TYPES, FishConfig, BOAT_UPGRADES, ZONES } from '../config/constants';

export interface FishingZone {
  /** Центр зелёной зоны (0-1) */
  center: number;
  /** Половина ширины зоны (0-0.5) */
  halfWidth: number;
  /** Скорость движения указателя (0-1 в секунду) */
  pointerSpeed: number;
  /** Направление движения: 1 или -1 */
  direction: number;
}

export interface FishingState {
  /** Текущее положение указателя (0-1) */
  pointerPosition: number;
  /** Целевая зелёная зона */
  zone: FishingZone;
  /** Прогресс вываживания (0-1) */
  progress: number;
  /** Завершено ли вываживание */
  isComplete: boolean;
  /** Успешное ли завершение */
  success: boolean | null;
  /** Время начала вываживания */
  startTime: number;
}

export interface FishingResult {
  success: boolean;
  fish: FishConfig;
  timeTaken: number;
  perfectCatch: boolean; // указатель не выходил за зону
}

/**
 * Генерирует зелёную зону в зависимости от сложности рыбы и уровня сети
 * @param fish Конфигурация рыбы
 * @param netLevel Уровень сети (0-3)
 * @returns Параметры зоны
 */
export function generateFishingZone(fish: FishConfig, netLevel: number = 0): FishingZone {
  // Базовая ширина зоны: чем сложнее рыба, тем уже зона
  const baseHalfWidth = Math.max(0.05, 0.25 - fish.difficulty * 0.2);

  // Бонус от сети: расширяет зону и замедляет указатель
  const netBonus = BOAT_UPGRADES.net.levels[Math.min(netLevel, 2)]?.zoneBonus ?? 0;
  const halfWidth = Math.min(0.4, baseHalfWidth + netBonus);

  // Центр зоны: случайно, но не слишком близко к краям
  const minCenter = halfWidth;
  const maxCenter = 1 - halfWidth;
  const center = minCenter + Math.random() * (maxCenter - minCenter);

  // Скорость указателя: сложнее рыба = быстрее
  const baseSpeed = 0.3 + fish.difficulty * 0.6;
  const netSpeedReduction = BOAT_UPGRADES.net.levels[Math.min(netLevel, 2)]?.speedReduction ?? 0;
  const pointerSpeed = baseSpeed * (1 - netSpeedReduction);

  // Случайное начальное направление
  const direction = Math.random() < 0.5 ? 1 : -1;

  return { center, halfWidth, pointerSpeed, direction };
}

/**
 * Создаёт начальное состояние вываживания
 * @param fish Конфигурация рыбы
 * @param netLevel Уровень сети
 * @returns Начальное состояние
 */
export function createFishingState(fish: FishConfig, netLevel: number = 0): FishingState {
  const zone = generateFishingZone(fish, netLevel);
  // Указатель начинает в случайной позиции
  const pointerPosition = Math.random();

  return {
    pointerPosition,
    zone,
    progress: 0,
    isComplete: false,
    success: null,
    startTime: Date.now(),
  };
}

/**
 * Обновляет состояние вываживания
 * @param state Текущее состояние
 * @param deltaTime Время кадра в секундах
 * @param playerInput Ввод игрока (-1 лево, 1 право, 0 без ввода)
 * @returns Новое состояние
 */
export function updateFishingState(
  state: FishingState,
  deltaTime: number,
  playerInput: number
): FishingState {
  if (state.isComplete) return state;

  // Движение указателя игрока
  const PLAYER_SPEED = 1.5; // Скорость реакции игрока (единиц в секунду)
  let newPointerPosition = state.pointerPosition + playerInput * PLAYER_SPEED * deltaTime;
  newPointerPosition = Math.max(0, Math.min(1, newPointerPosition));

  // Движение зелёной зоны (она "прыгает" по шкале)
  let newDirection = state.zone.direction;
  let newCenter = state.zone.center + state.zone.direction * state.zone.pointerSpeed * deltaTime;

  // Отражение от границ
  const minCenter = state.zone.halfWidth;
  const maxCenter = 1 - state.zone.halfWidth;

  if (newCenter <= minCenter) {
    newCenter = minCenter;
    newDirection = 1;
  } else if (newCenter >= maxCenter) {
    newCenter = maxCenter;
    newDirection = -1;
  }

  const newZone: FishingZone = {
    ...state.zone,
    center: newCenter,
    direction: newDirection,
  };

  // Проверка попадания в зону
  const zoneMin = newZone.center - newZone.halfWidth;
  const zoneMax = newZone.center + newZone.halfWidth;
  const inZone = newPointerPosition >= zoneMin && newPointerPosition <= zoneMax;

  // Прогресс увеличивается только когда указатель в зоне
  const progressGain = inZone ? deltaTime * 0.5 : 0; // 2 секунды для полного вываживания при идеальной игре
  const newProgress = Math.min(1, state.progress + progressGain);

  const isComplete = newProgress >= 1;
  const success = isComplete ? inZone : null; // Успех только если в зоне в момент завершения

  return {
    ...state,
    pointerPosition: newPointerPosition,
    zone: newZone,
    progress: newProgress,
    isComplete,
    success,
  };
}

/**
 * Пытается поймать рыбу в указанной зоне
 * @param zoneId ID зоны
 * @param netLevel Уровень сети
 * @returns Результат ловли (рыба или null если не уловили)
 */
export function attemptCatch(zoneId: string, netLevel: number = 0): FishConfig | null {
  const zone = Object.values(ZONES).find(z => z.id === zoneId);
  if (!zone) return null;

  // Выбираем случайную рыбу из доступных в зоне
  const availableFish = zone.fishTypes
    .map(id => FISH_TYPES[id as keyof typeof FISH_TYPES])
    .filter((f): f is FishConfig => f !== undefined);

  if (availableFish.length === 0) return null;

  const fish = availableFish[Math.floor(Math.random() * availableFish.length)];
  if (!fish) return null;

  // Шанс уловки зависит от зоны и уровня сети
  const baseChance = 0.7 - zone.dangerLevel * 0.15;
  const netBonus = BOAT_UPGRADES.net.levels[Math.min(netLevel, 2)]?.zoneBonus ?? 0;
  const catchChance = Math.min(0.95, baseChance + netBonus * 0.5);

  if (Math.random() > catchChance) {
    return null; // Рыба сорвалась
  }

  return fish;
}

/**
 * Вычисляет итоговый результат вываживания
 * @param state Финальное состояние
 * @param fish Пойманная рыба
 * @returns Результат с деталями
 */
export function calculateFishingResult(state: FishingState, fish: FishConfig): FishingResult {
  const timeTaken = (Date.now() - state.startTime) / 1000;

  // Проверяем "идеальный улов" — указатель никогда не выходил за зону
  // (упрощённо: если прогресс 1 и успех)
  const perfectCatch = state.success === true && state.progress >= 1;

  return {
    success: state.success ?? false,
    fish,
    timeTaken,
    perfectCatch,
  };
}