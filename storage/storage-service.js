import { ChromeLocalStorageEngine } from './chrome-local-storage.js';
import { DEFAULT_USER_SETTINGS } from '../models/settings.js';
import { STORAGE_KEYS, SCHEMA_VERSION, RECOMMENDATION_CONFIG } from '../config/constants.js';
export class StorageService {
  constructor(engine) {
    this.engine = engine || new ChromeLocalStorageEngine();
  }
  async getTasteProfile() {
    return this.engine.get(STORAGE_KEYS.USER_TASTE_PROFILE);
  }
  async saveTasteProfile(profile) {
    await this.engine.set(STORAGE_KEYS.USER_TASTE_PROFILE, profile);
  }
  async getUserAnimeStates() {
    const states = await this.engine.get(STORAGE_KEYS.USER_ANIME_STATES);
    return states || {};
  }
  async getUserAnimeState(animeId) {
    const states = await this.getUserAnimeStates();
    return states[animeId] || null;
  }
  async saveUserAnimeState(state) {
    const states = await this.getUserAnimeStates();
    states[state.animeId] = {
      ...state,
      updatedAt: Date.now()
    };
    await this.engine.set(STORAGE_KEYS.USER_ANIME_STATES, states);
  }
  async getCompletedLibrary() {
    const states = await this.getUserAnimeStates();
    return Object.values(states).filter(s => s.status === 'COMPLETED');
  }
  async getBookmarkedAnime() {
    const states = await this.getUserAnimeStates();
    return Object.values(states).filter(s => s.bookmarked === true);
  }
  async removeUserAnimeState(animeId) {
    const states = await this.getUserAnimeStates();
    if (states[animeId]) {
      delete states[animeId];
      await this.engine.set(STORAGE_KEYS.USER_ANIME_STATES, states);
    }
  }
  async getRecommendationSnapshot() {
    return this.engine.get(STORAGE_KEYS.RECOMMENDATION_SNAPSHOT);
  }
  async saveRecommendationSnapshot(snapshot) {
    await this.engine.set(STORAGE_KEYS.RECOMMENDATION_SNAPSHOT, snapshot);
  }
  async clearRecommendationSnapshot() {
    await this.engine.remove(STORAGE_KEYS.RECOMMENDATION_SNAPSHOT);
  }
  async getInteractionEvents(limit = RECOMMENDATION_CONFIG.MAX_CACHED_EVENTS) {
    const events = await this.engine.get(STORAGE_KEYS.INTERACTION_EVENTS);
    if (!events) return [];
    return events.slice(-limit);
  }
  async appendInteractionEvent(event) {
    const events = await this.getInteractionEvents(RECOMMENDATION_CONFIG.MAX_CACHED_EVENTS * 2);
    events.push(event);

    // Trim if too large
    const trimmed = events.slice(-RECOMMENDATION_CONFIG.MAX_CACHED_EVENTS);
    await this.engine.set(STORAGE_KEYS.INTERACTION_EVENTS, trimmed);
  }
  async getSettings() {
    const settings = await this.engine.get(STORAGE_KEYS.USER_SETTINGS);
    return settings ? {
      ...DEFAULT_USER_SETTINGS,
      ...settings
    } : {
      ...DEFAULT_USER_SETTINGS
    };
  }
  async saveSettings(settings) {
    const current = await this.getSettings();
    const updated = {
      ...current,
      ...settings
    };
    await this.engine.set(STORAGE_KEYS.USER_SETTINGS, updated);
    return updated;
  }

  // --- Custom External Anime Metadata Cache ---
  async getCustomAnime(id) {
    const customMap = (await this.engine.get(STORAGE_KEYS.CUSTOM_ANIME_METADATA)) || {};
    return customMap[id] || null;
  }
  async saveCustomAnime(anime) {
    const customMap = (await this.engine.get(STORAGE_KEYS.CUSTOM_ANIME_METADATA)) || {};
    customMap[anime.id] = anime;
    await this.engine.set(STORAGE_KEYS.CUSTOM_ANIME_METADATA, customMap);
  }
  async getAllCustomAnime() {
    const customMap = (await this.engine.get(STORAGE_KEYS.CUSTOM_ANIME_METADATA)) || {};
    return Object.values(customMap);
  }

  // --- Notification History ---
  async getNotificationHistory() {
    const history = await this.engine.get(STORAGE_KEYS.NOTIFICATION_HISTORY);
    return history || {};
  }
  async saveNotificationHistory(history) {
    await this.engine.set(STORAGE_KEYS.NOTIFICATION_HISTORY, history);
  }
  async exportUserData() {
    const dump = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      tasteProfile: await this.getTasteProfile(),
      userAnimeStates: await this.getUserAnimeStates(),
      interactionEvents: await this.getInteractionEvents(1000),
      recommendationSnapshot: await this.getRecommendationSnapshot(),
      settings: await this.getSettings(),
      customAnimeMetadata: await this.engine.get(STORAGE_KEYS.CUSTOM_ANIME_METADATA),
      notificationHistory: await this.getNotificationHistory()
    };
    return JSON.stringify(dump, null, 2);
  }
  async importUserData(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (!data || typeof data !== 'object') return false;
      if (data.tasteProfile) {
        await this.saveTasteProfile(data.tasteProfile);
      }
      if (data.userAnimeStates) {
        await this.engine.set(STORAGE_KEYS.USER_ANIME_STATES, data.userAnimeStates);
      }
      if (data.interactionEvents && Array.isArray(data.interactionEvents)) {
        await this.engine.set(STORAGE_KEYS.INTERACTION_EVENTS, data.interactionEvents);
      }
      if (data.recommendationSnapshot) {
        await this.saveRecommendationSnapshot(data.recommendationSnapshot);
      }
      if (data.settings) {
        await this.saveSettings(data.settings);
      }
      if (data.customAnimeMetadata) {
        await this.engine.set(STORAGE_KEYS.CUSTOM_ANIME_METADATA, data.customAnimeMetadata);
      }
      if (data.notificationHistory) {
        await this.saveNotificationHistory(data.notificationHistory);
      }
      return true;
    } catch {
      return false;
    }
  }
  async clearAllUserData() {
    await this.engine.remove(STORAGE_KEYS.USER_TASTE_PROFILE);
    await this.engine.remove(STORAGE_KEYS.USER_ANIME_STATES);
    await this.engine.remove(STORAGE_KEYS.INTERACTION_EVENTS);
    await this.engine.remove(STORAGE_KEYS.RECOMMENDATION_CACHE);
    await this.engine.remove(STORAGE_KEYS.RECOMMENDATION_SNAPSHOT);
    await this.engine.remove(STORAGE_KEYS.CUSTOM_ANIME_METADATA);
    await this.engine.remove(STORAGE_KEYS.NOTIFICATION_HISTORY);
  }
}