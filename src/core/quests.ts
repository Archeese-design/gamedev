/** Заказы жителей деревни: генерация, отслеживание, награды */

import { QUESTS, QuestId, FISH_TYPES, ZONES, ZoneId } from '../config/constants';

type QuestRequirements =
  | { readonly fishType: 'small_fish' | 'ancient_fish'; readonly amount: number }
  | { readonly zone: 'shallow' | 'deep' | 'fog'; readonly itemId: string };

export interface ActiveQuest {
  id: string;
  templateId: QuestId;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  rewards: {
    money: number;
    reputation: number;
    items?: string[];
  };
  requirements: QuestRequirements;
}

export interface QuestState {
  activeQuests: ActiveQuest[];
  completedQuests: string[];
  reputation: number;
  availableQuests: QuestId[];
}

/**
 * Создаёт начальное состояние заданий
 */
export function createQuestState(): QuestState {
  return {
    activeQuests: [],
    completedQuests: [],
    reputation: 0,
    availableQuests: Object.keys(QUESTS) as QuestId[],
  };
}

/**
 * Генерирует новый активный заказ на основе шаблона
 * @param templateId ID шаблона задания
 * @returns Активное задание или null
 */
export function generateQuest(templateId: QuestId): ActiveQuest | null {
  const template = QUESTS[templateId];
  if (!template) return null;

  // Подставляем динамические значения в описание
  let description: string = template.description;
  const req = template.requirements;

  if ('fishType' in req && req.fishType) {
    const fish = FISH_TYPES[req.fishType as keyof typeof FISH_TYPES];
    description = description.replace('{fishName}', fish.name);
    description = description.replace('{amount}', String(req.amount || 1));
  }
  if ('zone' in req && req.zone) {
    // Ключи ZONES в uppercase, а в QUESTS — lowercase
    const zoneKey = req.zone.toUpperCase() as keyof typeof ZONES;
    const zone = ZONES[zoneKey];
    description = description.replace('{zone}', zone.name);
  }

  return {
    id: `${templateId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    templateId,
    title: template.title,
    description,
    progress: 0,
    target: 'amount' in req ? req.amount : 1,
    completed: false,
    claimed: false,
    rewards: template.rewards,
    requirements: template.requirements,
  };
}

/**
 * Добавляет случайное задание (вызывается при посещении деревни)
 * @param state Текущее состояние заданий
 * @param maxActive Максимум активных заданий
 * @returns Новое состояние
 */
export function addRandomQuest(state: QuestState, maxActive: number = 3): QuestState {
  if (state.activeQuests.length >= maxActive) return state;
  if (state.availableQuests.length === 0) return state;

  // Выбираем случайное доступное задание
  const availableTemplates = state.availableQuests.filter(
    id => !state.activeQuests.some(q => q.templateId === id) &&
          !state.completedQuests.includes(id)
  );

  if (availableTemplates.length === 0) return state;

  const templateId = availableTemplates[Math.floor(Math.random() * availableTemplates.length)] as QuestId;
  const quest = generateQuest(templateId);

  if (!quest) return state;

  return {
    ...state,
    activeQuests: [...state.activeQuests, quest],
  };
}

/**
 * Обновляет прогресс заданий при сдаче улова
 * @param state Текущее состояние
 * @param fishType Тип сданной рыбы
 * @param amount Количество
 * @param zone Текущая зона (для заданий на поиск)
 * @returns Новое состояние
 */
export function updateQuestProgress(
  state: QuestState,
  fishType: string,
  amount: number,
  zone?: ZoneId
): QuestState {
  const newActiveQuests = state.activeQuests.map(quest => {
    if (quest.completed || quest.claimed) return quest;

    let newProgress = quest.progress;
    const req = quest.requirements;

    // Задания на доставку рыбы
    if ('fishType' in req && req.fishType === fishType) {
      newProgress = Math.min(quest.target, quest.progress + amount);
    }

    // Задания на поиск предметов в зоне
    if ('zone' in req && req.zone && zone && zone.toUpperCase() === req.zone.toUpperCase() && req.itemId) {
      // Упрощённо: шанс найти предмет при посещении зоны
      if (Math.random() < 0.3) {
        newProgress = quest.target;
      }
    }

    return {
      ...quest,
      progress: newProgress,
      completed: newProgress >= quest.target,
    };
  });

  return {
    ...state,
    activeQuests: newActiveQuests,
  };
}

/**
 * Забирает награду за выполненное задание
 * @param state Текущее состояние
 * @param questId ID задания
 * @returns { newState, rewards } или null если задание не найдено/не выполнено
 */
export function claimQuestReward(
  state: QuestState,
  questId: string
): { newState: QuestState; rewards: { money: number; reputation: number; items: string[] } } | null {
  const questIndex = state.activeQuests.findIndex(q => q.id === questId);
  if (questIndex === -1) return null;

  const quest = state.activeQuests[questIndex];
  if (!quest || !quest.completed || quest.claimed) return null;

  const newActiveQuests = [...state.activeQuests];
  newActiveQuests[questIndex] = { ...quest, claimed: true };

  const newCompletedQuests = [...state.completedQuests, quest.templateId];

  return {
    newState: {
      ...state,
      activeQuests: newActiveQuests,
      completedQuests: newCompletedQuests,
      reputation: state.reputation + quest.rewards.reputation,
      availableQuests: state.availableQuests.filter(id => id !== quest.templateId),
    },
    rewards: {
      money: quest.rewards.money,
      reputation: quest.rewards.reputation,
      items: quest.rewards.items || [],
    },
  };
}

/**
 * Удаляет выполненные и забранные задания (очистка списка)
 * @param state Текущее состояние
 * @returns Новое состояние
 */
export function cleanCompletedQuests(state: QuestState): QuestState {
  return {
    ...state,
    activeQuests: state.activeQuests.filter(q => !q.claimed),
  };
}

/**
 * Получает задания, доступные для взятия в деревне
 * @param state Текущее состояние
 * @returns Список шаблонов доступных заданий
 */
export function getAvailableQuestTemplates(state: QuestState): QuestId[] {
  return state.availableQuests.filter(
    id => !state.activeQuests.some(q => q.templateId === id) &&
          !state.completedQuests.includes(id)
  );
}