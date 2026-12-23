// Save / Load & Offline Rewards (localStorage)
import { createInitialState } from "./data.js";

const SAVE_KEY = "naruto_idle_rpg_save_v1";

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: createInitialState(), offlineSec: 0 };
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    const state = {
      ...base,
      ...parsed,
      guild: { ...base.guild, ...(parsed.guild || {}) },
      heroes: parsed.heroes || base.heroes,
      party: Array.isArray(parsed.party) && parsed.party.length > 0 ? parsed.party : base.party,
      inventoryGear: Array.isArray(parsed.inventoryGear) ? parsed.inventoryGear : [],
      claimedMissions: Array.isArray(parsed.claimedMissions) ? parsed.claimedMissions : [],
    };
    // Ensure offline cap matches prestige
    state.offlineCapHours = state.prestige >= 3 ? 24 : state.prestige >= 1 ? 12 : 8;
    const now = Date.now();
    const elapsedSec = Math.max(0, Math.floor((now - (state.lastSave || now)) / 1000));
    const capSec = state.offlineCapHours * 3600;
    return { state, offlineSec: Math.min(elapsedSec, capSec) };
  } catch (e) {
    console.warn("Save load failed, resetting:", e);
    return { state: createInitialState(), offlineSec: 0 };
  }
}

export function saveState(state) {
  try {
    state.lastSave = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Save failed:", e);
  }
}

export function computeOfflineRewards(state, seconds) {
  const mins = Math.max(1, Math.floor(seconds / 60));
  const stageMult = 1 + (state.maxStage - 1) * 0.28;
  const prestigeMult = 1 + (state.prestige || 0) * 0.25;
  return {
    seconds,
    ryo: Math.round(mins * 45 * stageMult * prestigeMult),
    exp: Math.round(mins * 38 * stageMult * prestigeMult),
    ore: Math.max(0, Math.floor(mins / 20)),
    gems: Math.max(0, Math.floor(mins / 60) * 10),
  };
}
