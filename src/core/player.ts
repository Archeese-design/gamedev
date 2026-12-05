/**
 * Unified Player State - combines economy, quests, notes, and stats
 * This is the main state object passed between scenes
 */

import { createEconomyState, EconomyState, getLanternDurationBonus, getBoatSpeed, getLanternRadius, getNetLevel, addFishToCargo, sellCargo, getUpgradeCost, buyUpgrade, loseCargoOnDeath } from './economy';
import { createQuestState, QuestState, generateQuest, addRandomQuest, updateQuestProgress, claimQuestReward, cleanCompletedQuests, getAvailableQuestTemplates, ActiveQuest } from './quests';
import { GameSaveData, saveGame, loadGame, hasSave, deleteSave, addFoundNote, updateStats, createNewGameSave } from './save';
import { getNotesDisplayData, checkNoteDiscovery, discoverNotes, getDiscoveryProgress, getUndiscoveredCount, NoteDisplayData } from './notes';
import { ZoneId, type BoatUpgradeId } from '../config/constants';

/**
 * Full player state combining all subsystems
 */
export interface PlayerState {
  economy: EconomyState;
  quests: QuestState;
  notes: {
    discoveredNotes: string[];
  };
  stats: {
    totalNightsSurvived: number;
    totalFishCaught: number;
    totalMoneyEarned: number;
    timesDied: number;
    totalDistanceTraveled: number;
  };
  boatLevel: number; // 0 = basic, 1 = hull level 2, 2 = hull level 3
  currentZone: 'shallow' | 'deep' | 'fog';
  equippedTackle: {
    hook?: string;
    line?: string;
    bait?: string;
  };
}

/**
 * Creates initial player state for a new game
 */
export function createInitialPlayerState(): PlayerState {
  return {
    economy: createEconomyState(),
    quests: createQuestState(),
    notes: {
      discoveredNotes: [],
    },
    stats: {
      totalNightsSurvived: 0,
      totalFishCaught: 0,
      totalMoneyEarned: 0,
      timesDied: 0,
      totalDistanceTraveled: 0,
    },
    boatLevel: 0,
    currentZone: 'shallow',
    equippedTackle: {},
  };
}

/**
 * Gets the fill ratio of the hold (0-1)
 */
export function getHoldFillRatio(state: PlayerState): number {
  if (state.economy.maxCargoCapacity === 0) return 0;
  return state.economy.totalWeight / state.economy.maxCargoCapacity;
}

/**
 * Превращает плоский id улучшения из UPGRADE_CONFIG (hull_1, net_2, …)
 * в базовый id из BOAT_UPGRADES (hull, net, …), по которому работает
 * экономика (уровни хранятся в economy.upgrades.<базовый id>).
 */
export function resolveBaseUpgradeId(upgradeId: string): BoatUpgradeId {
  return upgradeId.split('_')[0] as BoatUpgradeId;
}

/**
 * Checks if player can afford an upgrade
 */
export function canPurchaseUpgrade(state: PlayerState, upgradeId: string): boolean {
  const costInfo = getUpgradeCost(state.economy, resolveBaseUpgradeId(upgradeId));
  return costInfo.canAfford;
}

/**
 * Purchases an upgrade
 */
export function purchaseUpgrade(state: PlayerState, upgradeId: string): PlayerState | null {
  const newEconomy = buyUpgrade(state.economy, resolveBaseUpgradeId(upgradeId));
  if (!newEconomy) return null;

  // Update boat level based on hull upgrade
  let newBoatLevel = state.boatLevel;
  if (upgradeId.startsWith('hull_')) {
    const parts = upgradeId.split('_');
    const level = parts[1] ? parseInt(parts[1], 10) : 1;
    newBoatLevel = Math.max(newBoatLevel, level - 1); // hull_1 = level 0, hull_2 = level 1, hull_3 = level 2
  }

  return {
    ...state,
    economy: newEconomy,
    boatLevel: newBoatLevel,
  };
}

/**
 * Sells all fish in hold
 */
export function sellAllFish(state: PlayerState): { newState: PlayerState; moneyEarned: number } {
  const { newState: newEconomy, result } = sellCargo(state.economy, state.quests.activeQuests);

  // Update stats
  const newStats = { ...state.stats };
  newStats.totalMoneyEarned += result.moneyEarned;
  newStats.totalFishCaught += result.itemsSold.reduce((sum, item) => sum + item.count, 0);

  return {
    newState: {
      ...state,
      economy: newEconomy,
      stats: newStats,
    },
    moneyEarned: result.moneyEarned,
  };
}

/**
 * Adds fish to hold (alias for addFishToCargo with PlayerState)
 */
export function addFishToHold(state: PlayerState, fishType: string, count: number = 1, quality: number = 1): { success: boolean; newState: PlayerState } {
  const newEconomy = addFishToCargo(state.economy, fishType as any, count);
  if (!newEconomy) {
    return { success: false, newState: state };
  }

  // Update stats
  const newStats = { ...state.stats };
  newStats.totalFishCaught += count;

  return {
    success: true,
    newState: {
      ...state,
      economy: newEconomy,
      stats: newStats,
    },
  };
}

/**
 * Starts a quest (adds it to active quests)
 */
export function startQuest(state: PlayerState, questId: string): PlayerState {
  const quest = generateQuest(questId as any);
  if (!quest) return state;

  // Не начинать задание, если оно уже активно или выполнено
  if (state.quests.activeQuests.some(q => q.templateId === questId)) return state;
  if (state.quests.completedQuests.includes(questId)) return state;

  return {
    ...state,
    quests: {
      ...state.quests,
      activeQuests: [...state.quests.activeQuests, quest],
      availableQuests: state.quests.availableQuests.filter(id => id !== questId),
    },
  };
}

/**
 * Completes a quest (marks as completed and gives rewards)
 */
export function completeQuest(state: PlayerState, questId: string): { newState: PlayerState; rewards: { money: number; reputation: number; items: string[] } } | null {
  const result = claimQuestReward(state.quests, questId);
  if (!result) return null;

  // Add money to economy
  const newEconomy = {
    ...state.economy,
    money: state.economy.money + result.rewards.money,
  };

  // Update stats
  const newStats = { ...state.stats };
  newStats.totalMoneyEarned += result.rewards.money;

  return {
    newState: {
      ...state,
      economy: newEconomy,
      quests: result.newState,
      stats: newStats,
    },
    rewards: result.rewards,
  };
}

/**
 * Quest display data for UI
 */
export interface QuestDisplayData {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  rewards: { money: number; reputation: number; items?: string[] };
}

/**
 * Gets quest display data for UI
 */
export function getQuestDisplayData(state: PlayerState): QuestDisplayData[] {
  return state.quests.activeQuests.map(q => ({
    id: q.id,
    title: q.title,
    description: q.description,
    progress: q.progress,
    target: q.target,
    completed: q.completed,
    claimed: q.claimed,
    rewards: q.rewards,
  }));
}

/**
 * Gets available quest templates for UI
 */
export function getAvailableQuests(state: PlayerState): string[] {
  return getAvailableQuestTemplates(state.quests);
}

/**
 * Consumes equipped tackle at start of night (returns modifiers)
 */
export function consumeEquippedTackle(state: PlayerState): { zoneSizeBonus: number; pointerSpeedReduction: number; rareFishChanceBonus: number } {
  const tackle = state.equippedTackle;
  let zoneSizeBonus = 0;
  let pointerSpeedReduction = 0;
  let rareFishChanceBonus = 0;

  // In a full implementation, this would look up the tackle effects
  // For now, return empty modifiers - tackle effects are applied in NightScene directly
  return { zoneSizeBonus, pointerSpeedReduction, rareFishChanceBonus };
}

/**
 * Adds a random quest when visiting village
 */
export function addVillageQuest(state: PlayerState): PlayerState {
  return {
    ...state,
    quests: addRandomQuest(state.quests),
  };
}

/**
 * Cleans completed quests
 */
export function cleanQuests(state: PlayerState): PlayerState {
  return {
    ...state,
    quests: cleanCompletedQuests(state.quests),
  };
}

/**
 * Updates quest progress when catching fish
 * @param zone lowercase zone key ('shallow' | 'deep' | 'fog') matching notes.ts and NOTES.foundInZone
 */
export function updateQuestsOnCatch(state: PlayerState, fishType: string, amount: number, zone?: string): PlayerState {
  return {
    ...state,
    quests: updateQuestProgress(state.quests, fishType, amount, zone as ZoneId | undefined),
  };
}

/**
 * Checks for note discoveries based on triggers
 */
export function checkAndDiscoverNotes(state: PlayerState, trigger: { type: 'first_night' | 'zone_enter' | 'catch_rare' | 'quest_complete' | 'final_escape'; zone?: string; fish?: string; quest?: string }): PlayerState {
  const newNotes = checkNoteDiscovery(state, trigger);
  if (newNotes.length === 0) return state;

  return {
    ...state,
    notes: {
      ...state.notes,
      discoveredNotes: [...new Set([...state.notes.discoveredNotes, ...newNotes])],
    },
  };
}

/**
 * Gets lantern duration bonus in milliseconds
 */
export function getLanternDurationBonusMs(state: PlayerState): number {
  return getLanternDurationBonus(state.economy) * 1000; // Convert seconds to ms
}

/**
 * Gets boat speed in pixels/second
 */
export function getBoatSpeedPx(state: PlayerState): number {
  return getBoatSpeed(state.economy);
}

/**
 * Gets lantern radius in pixels
 */
export function getLanternRadiusPx(state: PlayerState): number {
  return getLanternRadius(state.economy);
}

/**
 * Gets net level
 */
export function getNetLevelValue(state: PlayerState): number {
  return getNetLevel(state.economy);
}

/**
 * Loses cargo on death
 */
export function loseCargo(state: PlayerState, lossRatio: number = 0.5): PlayerState {
  return {
    ...state,
    economy: loseCargoOnDeath(state.economy, lossRatio),
    stats: {
      ...state.stats,
      timesDied: state.stats.timesDied + 1,
    },
  };
}

/**
 * Increments night survived
 */
export function surviveNight(state: PlayerState): PlayerState {
  return {
    ...state,
    stats: {
      ...state.stats,
      totalNightsSurvived: state.stats.totalNightsSurvived + 1,
    },
  };
}

/**
 * Converts PlayerState to GameSaveData for saving
 */
function playerStateToSaveData(state: PlayerState): GameSaveData {
  const baseSave = createNewGameSave();
  return {
    ...baseSave,
    economy: state.economy,
    quests: state.quests,
    boatPosition: { x: 512, y: 650 }, // Default position
    currentPhase: 'village',
    foundNotes: state.notes.discoveredNotes,
    stats: {
      totalFishCaught: state.stats.totalFishCaught,
      totalMoneyEarned: state.stats.totalMoneyEarned,
      totalTrips: state.stats.totalNightsSurvived,
      deaths: state.stats.timesDied,
      perfectCatches: 0,
    },
    timestamp: Date.now(),
  };
}

/**
 * Converts GameSaveData to PlayerState for loading
 */
function saveDataToPlayerState(save: GameSaveData): PlayerState {
  return {
    economy: save.economy,
    quests: save.quests,
    notes: {
      discoveredNotes: save.foundNotes,
    },
    stats: {
      totalNightsSurvived: save.stats.totalTrips,
      totalFishCaught: save.stats.totalFishCaught,
      totalMoneyEarned: save.stats.totalMoneyEarned,
      timesDied: save.stats.deaths,
      totalDistanceTraveled: 0,
    },
    boatLevel: save.economy.upgrades.hull > 0 ? save.economy.upgrades.hull - 1 : 0,
    currentZone: save.currentZone?.toLowerCase() as 'shallow' | 'deep' | 'fog' || 'shallow',
    equippedTackle: {},
  };
}

/**
 * Saves the game
 */
export function savePlayerState(state: PlayerState): void {
  saveGame(playerStateToSaveData(state));
}

/**
 * Loads the game
 */
export function loadPlayerState(): PlayerState | null {
  const save = loadGame();
  if (!save) return null;
  return saveDataToPlayerState(save);
}

/**
 * Checks if save exists
 */
export function hasPlayerSave(): boolean {
  return hasSave();
}

/**
 * Deletes save
 */
export function deletePlayerSave(): void {
  deleteSave();
}

/**
 * Gets notes display data for journal UI
 */
export function getNotesData(state: PlayerState): NoteDisplayData[] {
  return getNotesDisplayData(state);
}

/**
 * Gets discovery progress (0-1)
 */
export function getNotesProgress(state: PlayerState): number {
  return getDiscoveryProgress(state);
}

// Re-export types
export type { EconomyState, QuestState, ActiveQuest, NoteDisplayData, GameSaveData };
export { createEconomyState, addFishToCargo, sellCargo, getUpgradeCost, buyUpgrade, getLanternDurationBonus, getBoatSpeed, getLanternRadius, getNetLevel, loseCargoOnDeath } from './economy';
export { createQuestState, generateQuest, addRandomQuest, updateQuestProgress, claimQuestReward, cleanCompletedQuests, getAvailableQuestTemplates } from './quests';
export { saveGame, loadGame, hasSave, deleteSave, addFoundNote, updateStats, createNewGameSave } from './save';
export { getNotesDisplayData, checkNoteDiscovery, discoverNotes, getDiscoveryProgress, getUndiscoveredCount } from './notes';