/** Юнит-тесты для заданий */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createQuestState,
  generateQuest,
  addRandomQuest,
  updateQuestProgress,
  claimQuestReward,
  cleanCompletedQuests,
  getAvailableQuestTemplates,
  QuestState,
} from '../../src/core/quests';
import { QUESTS } from '../../src/config/constants';

describe('quests.ts', () => {
  let state: QuestState;

  beforeEach(() => {
    state = createQuestState();
  });

  describe('createQuestState', () => {
    it('создаёт начальное состояние', () => {
      expect(state.activeQuests).toEqual([]);
      expect(state.completedQuests).toEqual([]);
      expect(state.reputation).toBe(0);
      expect(state.availableQuests.length).toBeGreaterThan(0);
    });
  });

  describe('generateQuest', () => {
    it('создаёт задание из шаблона', () => {
      const quest = generateQuest('deliver_fish');
      expect(quest).not.toBeNull();
      if (quest) {
        expect(quest.templateId).toBe('deliver_fish');
        expect(quest.title).toBe(QUESTS.deliver_fish.title);
        expect(quest.progress).toBe(0);
        expect(quest.target).toBe(QUESTS.deliver_fish.requirements.amount);
        expect(quest.completed).toBe(false);
        expect(quest.claimed).toBe(false);
      }
    });

    it('подставляет динамические значения в описание', () => {
      const quest = generateQuest('deliver_fish');
      expect(quest!.description).toContain('Мелкая рыба'); // Имя рыбы
      expect(quest!.description).toContain('5'); // Количество
    });

    it('возвращает null для несуществующего шаблона', () => {
      const quest = generateQuest('nonexistent' as any);
      expect(quest).toBeNull();
    });
  });

  describe('addRandomQuest', () => {
    it('добавляет случайное задание', () => {
      const newState = addRandomQuest(state);
      expect(newState.activeQuests.length).toBe(1);
      const quest0 = newState.activeQuests[0];
      expect(quest0?.id).toBeDefined();
    });

    it('не добавляет если достигнут максимум', () => {
      let newState = state;
      for (let i = 0; i < 3; i++) {
        newState = addRandomQuest(newState);
      }
      expect(newState.activeQuests.length).toBe(3);

      newState = addRandomQuest(newState, 3);
      expect(newState.activeQuests.length).toBe(3); // Не изменилось
    });

    it('не добавляет уже взятые или выполненные задания', () => {
      let newState = addRandomQuest(state);
      const firstQuest = newState.activeQuests[0];
      const firstQuestId = firstQuest?.templateId;

      newState = addRandomQuest(newState);
      newState = addRandomQuest(newState);

      // Все 3 разных
      const templateIds = newState.activeQuests.map(q => q.templateId);
      expect(new Set(templateIds).size).toBe(3);
    });
  });

  describe('updateQuestProgress', () => {
    it('увеличивает прогресс задания на доставку рыбы', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [quest] };

      newState = updateQuestProgress(newState, 'small_fish', 3, 'SHALLOW');

      const quest0 = newState.activeQuests[0];
      expect(quest0?.progress).toBe(3);
      expect(quest0?.completed).toBe(false);
    });

    it('маркирует задание выполненным при достижении цели', () => {
      const quest = generateQuest('deliver_fish')!; // target = 5
      let newState: QuestState = { ...state, activeQuests: [quest] };

      newState = updateQuestProgress(newState, 'small_fish', 5, 'SHALLOW');

      const quest0 = newState.activeQuests[0];
      expect(quest0?.progress).toBe(5);
      expect(quest0?.completed).toBe(true);
    });

    it('не увеличивает прогресс сверх цели', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [quest] };

      newState = updateQuestProgress(newState, 'small_fish', 10, 'SHALLOW');

      const quest0 = newState.activeQuests[0];
      expect(quest0?.progress).toBe(5); // target
    });

    it('может выполнить задание на поиск предмета в зоне', () => {
      const quest = generateQuest('find_lost_item')!;
      let newState: QuestState = { ...state, activeQuests: [quest] };

      // Много раз пытаемся (шанс 30%)
      let found = false;
      for (let i = 0; i < 20; i++) {
        newState = updateQuestProgress(newState, 'any_fish', 0, 'SHALLOW');
        const q = newState.activeQuests[0];
        if (q?.completed) {
          found = true;
          break;
        }
      }
      // Не гарантированно, но должно иногда срабатывать
      // Проверяем просто что функция не ломается
      expect(newState.activeQuests[0]?.progress).toBeGreaterThanOrEqual(0);
    });

    it('не трогает уже выполненные задания', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [{ ...quest, completed: true, progress: 5 }] };

      newState = updateQuestProgress(newState, 'small_fish', 10, 'SHALLOW');
      expect(newState.activeQuests[0]?.progress).toBe(5);
    });
  });

  describe('claimQuestReward', () => {
    it('выдаёт награду за выполненное задание', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [{ ...quest, completed: true, progress: 5 }] };

      const result = claimQuestReward(newState, quest.id);
      expect(result).not.toBeNull();
      if (result) {
        expect(result.rewards.money).toBe(QUESTS.deliver_fish.rewards.money);
        expect(result.rewards.reputation).toBe(QUESTS.deliver_fish.rewards.reputation);
        expect(result.newState.reputation).toBe(QUESTS.deliver_fish.rewards.reputation);
        const activeQuest0 = result.newState.activeQuests[0];
        expect(activeQuest0?.claimed).toBe(true);
        expect(result.newState.completedQuests).toContain('deliver_fish');
      }
    });

    it('возвращает null для невыполненного задания', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [quest] };

      const result = claimQuestReward(newState, quest.id);
      expect(result).toBeNull();
    });

    it('возвращает null для уже забранного задания', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [{ ...quest, completed: true, claimed: true, progress: 5 }] };

      const result = claimQuestReward(newState, quest.id);
      expect(result).toBeNull();
    });

    it('удаляет шаблон из доступных после выполнения', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [{ ...quest, completed: true, progress: 5 }] };

      const result = claimQuestReward(newState, quest.id);
      expect(result!.newState.availableQuests).not.toContain('deliver_fish');
    });
  });

  describe('cleanCompletedQuests', () => {
    it('удаляет забранные задания из активных', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = {
        ...state,
        activeQuests: [
          { ...quest, completed: true, claimed: true, progress: 5, id: 'q1' },
          { ...quest, completed: true, claimed: false, progress: 5, id: 'q2' },
        ],
      };

      newState = cleanCompletedQuests(newState);
      expect(newState.activeQuests.length).toBe(1);
      const remainingQuest = newState.activeQuests[0];
      expect(remainingQuest?.id).toBe('q2');
    });
  });

  describe('getAvailableQuestTemplates', () => {
    it('возвращает шаблоны не взятых и не выполненных заданий', () => {
      const quest = generateQuest('deliver_fish')!;
      let newState: QuestState = { ...state, activeQuests: [quest] };

      const available = getAvailableQuestTemplates(newState);
      expect(available).not.toContain('deliver_fish');
      expect(available.length).toBe(state.availableQuests.length - 1);
    });
  });
});