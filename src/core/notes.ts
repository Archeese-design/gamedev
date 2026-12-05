/**
 * Notes/Journal system - pure logic for discovered notes.
 * No Phaser dependencies.
 */

import { NOTES, type NoteId } from '@config/constants';
import { PlayerState } from './player';

export interface NoteDisplayData {
  id: NoteId;
  title: string;
  text: string;
  location: string;
  discovered: boolean;
  discoveredAt?: number;
}

/**
 * Gets all notes formatted for journal UI
 */
export function getNotesDisplayData(state: PlayerState): NoteDisplayData[] {
  return Object.values(NOTES).map(note => {
    const discovered = state.notes.discoveredNotes.includes(note.id);
    const data: NoteDisplayData = {
      id: note.id,
      title: note.title,
      text: note.text,
      location: note.foundInZone,
      discovered
    };
    if (discovered) {
      data.discoveredAt = Date.now();
    }
    return data;
  });
}

/**
 * Checks if a note should be discovered based on zone
 */
export function checkNoteDiscovery(
  state: PlayerState,
  trigger: { type: 'first_night' | 'zone_enter' | 'catch_rare' | 'quest_complete' | 'final_escape'; zone?: string; fish?: string; quest?: string }
): NoteId[] {
  const newlyDiscovered: NoteId[] = [];

  for (const note of Object.values(NOTES)) {
    if (state.notes.discoveredNotes.includes(note.id)) continue;

    let shouldDiscover = false;

    switch (trigger.type) {
      case 'first_night':
        shouldDiscover = note.foundInZone === 'shallow' && note.order === 1;
        break;
      case 'zone_enter':
        shouldDiscover = trigger.zone === note.foundInZone;
        break;
      case 'catch_rare':
        shouldDiscover = note.foundInZone === 'fog';
        break;
      case 'quest_complete':
        shouldDiscover = note.foundInZone === 'deep' && note.order === 4;
        break;
      case 'final_escape':
        shouldDiscover = note.foundInZone === 'fog' && note.order === 5;
        break;
    }

    if (shouldDiscover) {
      newlyDiscovered.push(note.id);
    }
  }

  return newlyDiscovered;
}

/**
 * Adds discovered notes to player state
 */
export function discoverNotes(state: PlayerState, noteIds: NoteId[]): PlayerState {
  if (noteIds.length === 0) return state;

  const newState = { ...state };
  const newDiscovered = [...new Set([...state.notes.discoveredNotes, ...noteIds])];
  newState.notes = { ...state.notes, discoveredNotes: newDiscovered };
  return newState;
}

/**
 * Gets undiscovered note count
 */
export function getUndiscoveredCount(state: PlayerState): number {
  return Object.keys(NOTES).length - state.notes.discoveredNotes.length;
}

/**
 * Gets discovery progress as percentage
 */
export function getDiscoveryProgress(state: PlayerState): number {
  return state.notes.discoveredNotes.length / Object.keys(NOTES).length;
}