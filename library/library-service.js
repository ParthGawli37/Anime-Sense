import { TasteProfileService } from '../profile/taste-profile-service.js';
import { RecommendationEngine } from '../recommendation/recommendation-engine.js';
import { EXTENSION_VERSION } from '../config/constants.js';
import { matchesAnimeQuery } from '../utils/search-matcher.js';
export class LibraryService {
  constructor(storage, metadataProvider, tasteService, recommendationEngine) {
    this.storage = storage;
    this.metadataProvider = metadataProvider;
    this.tasteService = tasteService || new TasteProfileService(storage, metadataProvider);
    this.recommendationEngine = recommendationEngine || new RecommendationEngine(metadataProvider);
  }
  clearSessionSkippedIds() {
    // Snapshot-driven state management handles skipped items via persistent snapshot
  }

  /**
   * Completes the Onboarding flow:
   * 1. Initializes the Taste Profile from declared preferences & ratings
   * 2. Marks onboardingCompleted = true in UserSettings
   * 3. Generates the first personalized Home recommendation snapshot
   * 4. Persists snapshot to storage
   */
  async completeOnboarding(data) {
    await this.tasteService.initializeFromOnboarding(data);
    await this.storage.saveSettings({
      onboardingCompleted: true
    });
    return this.generateNewHomeSnapshot(10);
  }

  /**
   * Skips Onboarding:
   * 1. Marks onboardingCompleted = true in UserSettings
   * 2. Generates the initial cold-start recommendation snapshot
   */
  async skipOnboarding() {
    await this.storage.saveSettings({
      onboardingCompleted: true
    });
    return this.generateNewHomeSnapshot(10);
  }

  /**
   * Recalibrates taste from Settings without wiping library or interaction events.
   */
  async recalibrateTaste(data) {
    await this.tasteService.initializeFromOnboarding(data);
    return this.generateNewHomeSnapshot(10);
  }

  /**
   * Retrieves the current persistent Home recommendation snapshot.
   * If a snapshot exists (even if empty or partially consumed), it is restored without recalculation.
   * If no snapshot exists or forceRefresh is true, a fresh snapshot is generated and persisted.
   */
  async getHomeRecommendations(forceRefresh = false, limit = 10) {
    if (!forceRefresh) {
      const existing = await this.storage.getRecommendationSnapshot();
      if (existing) {
        return existing;
      }
    }
    return this.generateNewHomeSnapshot(limit);
  }

  /**
   * Explicitly generates a NEW recommendation snapshot and persists it.
   * Only called on explicit user refresh (e.g. clicking AnimeSense header) or initial startup.
   */
  async generateNewHomeSnapshot(limit = 10) {
    const profile = await this.tasteService.getTasteProfile();
    const userStates = await this.storage.getUserAnimeStates();
    const recs = await this.recommendationEngine.generateRecommendations(profile, userStates, {
      limit
    });
    const snapshot = {
      snapshotId: `snapshot_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      recommendations: recs,
      profileConfidence: recs[0]?.explanation.confidenceLevel || 'COLD_START',
      algorithmVersion: EXTENSION_VERSION
    };
    await this.storage.saveRecommendationSnapshot(snapshot);
    return snapshot;
  }

  /**
   * Toggles or sets bookmark state on an anime.
   * BOOKMARK IS NEUTRAL: weightDelta = 0.0, does not affect taste profile vectors.
   * Does NOT reset search, does NOT regenerate home recommendations.
   */
  async toggleBookmark(animeId, explicitEnabled, notificationEnabled) {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found.`);
    }
    const now = Date.now();
    let state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'NONE',
      bookmarked: false,
      notificationEnabled: false,
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    const newBookmarked = explicitEnabled !== undefined ? explicitEnabled : !state.bookmarked;
    state.bookmarked = newBookmarked;
    state.updatedAt = now;
    if (notificationEnabled !== undefined) {
      state.notificationEnabled = notificationEnabled;
    }

    // Set initial known metadata for background tracking if bookmarked
    if (newBookmarked) {
      if (state.lastKnownEpisodes === undefined) {
        state.lastKnownEpisodes = anime.episodes;
      }
      if (state.lastKnownStatus === undefined) {
        state.lastKnownStatus = anime.releaseStatus || anime.status || 'COMPLETED';
      }
      if (state.lastKnownSeasonCount === undefined) {
        state.lastKnownSeasonCount = anime.seasons ? anime.seasons.length : 1;
      }
    }
    await this.storage.saveUserAnimeState(state);

    // Record neutral interaction event (0.0 weight delta)
    await this.tasteService.recordInteraction({
      animeId,
      type: newBookmarked ? 'BOOKMARK' : 'UNBOOKMARK',
      weightDelta: 0.0,
      timestamp: now
    });
    return {
      state,
      bookmarked: newBookmarked
    };
  }

  /**
   * Sets the notification preference for a bookmarked anime.
   */
  async setBookmarkNotification(animeId, enabled) {
    const now = Date.now();
    let state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'NONE',
      bookmarked: true,
      notificationEnabled: enabled,
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    state.notificationEnabled = enabled;
    state.updatedAt = now;
    await this.storage.saveUserAnimeState(state);
    return state;
  }

  /**
   * Marks an anime (or specific season) as COMPLETED.
   * - Updates UserAnimeState with completion timestamp & status: 'COMPLETED'
   * - If already bookmarked, preserves bookmarked: true!
   * - Feeds anime features into the UserTasteProfile
   * - ONLY removes that specific anime from the current Home snapshot
   * - Optionally records explicit 1-5 face rating
   */
  async markComplete(animeId, rating, seasonNumber) {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found in catalog.`);
    }
    const now = Date.now();

    // 1. Record MARK_COMPLETED interaction event and update TasteProfile
    let updatedProfile = await this.tasteService.recordInteraction({
      animeId,
      type: 'MARK_COMPLETED',
      timestamp: now
    });

    // 2. If rating provided, record rating as well
    if (typeof rating === 'number' && rating >= 1 && rating <= 10) {
      updatedProfile = await this.tasteService.recordInteraction({
        animeId,
        type: 'EXPLICIT_RATING',
        metadata: {
          ratingValue: rating
        },
        timestamp: now
      });
    }

    // 3. Fetch updated UserAnimeState
    const state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'COMPLETED',
      completedAt: now,
      userRating: rating,
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    state.status = 'COMPLETED';
    state.completedAt = now;
    if (typeof rating === 'number') {
      state.userRating = rating;
    }
    state.updatedAt = now;
    if (typeof seasonNumber === 'number' && seasonNumber > 0) {
      if (!state.seasonProgress) state.seasonProgress = {};
      state.seasonProgress[seasonNumber] = {
        seasonNumber,
        status: 'COMPLETED',
        userRating: rating,
        updatedAt: now
      };
    }
    await this.storage.saveUserAnimeState(state);

    // 4. Remove ONLY this anime from the persistent snapshot without regenerating or reordering others
    let snapshot = await this.storage.getRecommendationSnapshot();
    if (snapshot) {
      snapshot.recommendations = snapshot.recommendations.filter(r => r.anime.id !== animeId);
      snapshot.updatedAt = now;
      await this.storage.saveRecommendationSnapshot(snapshot);
    } else {
      snapshot = await this.generateNewHomeSnapshot(10);
    }
    return {
      state,
      profile: updatedProfile,
      snapshot,
      recommendations: snapshot.recommendations
    };
  }

  /**
   * Updates user watching status (e.g. WATCHING, PLANNED, CAUGHT_UP).
   * Preserves bookmark state and timestamps.
   */
  async updateWatchStatus(animeId, status, seasonNumber) {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found in catalog.`);
    }
    const now = Date.now();
    let state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'NONE',
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    state.status = status;
    state.updatedAt = now;
    if (status === 'COMPLETED' && !state.completedAt) {
      state.completedAt = now;
    }
    if (typeof seasonNumber === 'number' && seasonNumber > 0) {
      if (!state.seasonProgress) state.seasonProgress = {};
      state.seasonProgress[seasonNumber] = {
        seasonNumber,
        status,
        updatedAt: now
      };
    }
    await this.storage.saveUserAnimeState(state);
    if (status === 'WATCHING') {
      await this.tasteService.recordInteraction({
        animeId,
        type: 'WATCH_PROGRESS',
        timestamp: now
      });
    }
    return state;
  }

  /**
   * Skips a recommendation from Home feed.
   */
  async skipAnime(animeId) {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found in catalog.`);
    }
    const now = Date.now();

    // Record evaluation signal
    await this.tasteService.recordInteraction({
      animeId,
      type: 'DISMISS_RECOMMENDATION',
      timestamp: now
    });

    // Remove ONLY this anime from the persistent snapshot
    let snapshot = await this.storage.getRecommendationSnapshot();
    if (snapshot) {
      snapshot.recommendations = snapshot.recommendations.filter(r => r.anime.id !== animeId);
      snapshot.updatedAt = now;
      await this.storage.saveRecommendationSnapshot(snapshot);
    } else {
      snapshot = await this.generateNewHomeSnapshot(10);
      snapshot.recommendations = snapshot.recommendations.filter(r => r.anime.id !== animeId);
      await this.storage.saveRecommendationSnapshot(snapshot);
    }
    return {
      ...snapshot,
      recommendations: snapshot.recommendations
    };
  }

  /**
   * Removes an anime from COMPLETED.
   * - Transitions status from 'COMPLETED' to 'NONE'
   * - If bookmarked === true, preserves the anime in bookmarks
   * - Rolls back the completion taste delta (neutral correction, NOT dislike)
   */
  async removeFromCompleted(animeId) {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found in catalog.`);
    }
    const now = Date.now();

    // Record REMOVE_COMPLETED event to roll back completion signal
    const updatedProfile = await this.tasteService.recordInteraction({
      animeId,
      type: 'REMOVE_COMPLETED',
      timestamp: now
    });
    let state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'NONE',
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    state.status = 'NONE';
    state.completedAt = null;
    state.updatedAt = now;
    await this.storage.saveUserAnimeState(state);
    return {
      state,
      profile: updatedProfile
    };
  }

  /**
   * Rates an anime without modifying the current Home snapshot.
   */
  async rateAnime(animeId, rating) {
    if (rating < 1 || rating > 10) {
      throw new Error('Rating must be between 1 and 5 (or 1 and 10).');
    }
    const now = Date.now();
    const updatedProfile = await this.tasteService.recordInteraction({
      animeId,
      type: 'EXPLICIT_RATING',
      metadata: {
        ratingValue: rating
      },
      timestamp: now
    });
    let state = (await this.storage.getUserAnimeState(animeId)) || {
      animeId,
      status: 'NONE',
      seasonProgress: {},
      createdAt: now,
      updatedAt: now
    };
    state.userRating = rating;
    state.updatedAt = now;
    await this.storage.saveUserAnimeState(state);
    return {
      state,
      profile: updatedProfile
    };
  }

  /**
   * Retrieves the user's unified personal anime collection (My Anime).
   * Supports filtering by status:
   * - ALL: everything relevant (bookmarked or with an active watch status)
   * - BOOKMARKED: bookmarked === true
   * - COMPLETED: status === 'COMPLETED'
   * - WATCHING: status === 'WATCHING'
   * - PLANNED: status === 'PLANNED'
   * - CAUGHT_UP: status === 'CAUGHT_UP'
   */
  async getCompletedLibrary(searchQuery = '', genreFilter = '', statusFilter = 'COMPLETED', typeFilter = '') {
    const rawStates = await this.storage.getUserAnimeStates();
    const cleanQuery = searchQuery.trim();
    const cleanGenre = genreFilter.trim().toLowerCase();
    const cleanType = typeFilter.trim().toUpperCase();
    const items = [];
    for (const [animeId, state] of Object.entries(rawStates)) {
      // 1. Filter by Status
      if (statusFilter === 'BOOKMARKED') {
        if (!state.bookmarked) continue;
      } else if (statusFilter === 'COMPLETED') {
        if (state.status !== 'COMPLETED') continue;
      } else if (statusFilter === 'WATCHING') {
        if (state.status !== 'WATCHING') continue;
      } else if (statusFilter === 'PLANNED') {
        if (state.status !== 'PLANNED') continue;
      } else if (statusFilter === 'CAUGHT_UP') {
        if (state.status !== 'CAUGHT_UP') continue;
      } else if (statusFilter === 'ALL') {
        // Relevant if bookmarked or has any active watch status
        if (!state.bookmarked && state.status === 'NONE') continue;
      } else {
        if (state.status !== statusFilter) continue;
      }
      const anime = await this.metadataProvider.getAnimeById(animeId);
      if (!anime) continue;

      // 2. Filter by search query
      if (cleanQuery) {
        if (!matchesAnimeQuery(anime, cleanQuery)) continue;
      }

      // 3. Filter by genre
      if (cleanGenre) {
        const matchesGenre = anime.genres.some(g => g.toLowerCase() === cleanGenre);
        if (!matchesGenre) continue;
      }

      // 4. Filter by type/format
      if (cleanType) {
        const animeFormat = (anime.format || anime.type || 'TV').toUpperCase();
        if (animeFormat !== cleanType) continue;
      }
      items.push({
        state,
        anime
      });
    }

    // Sort by completion / update timestamp descending
    items.sort((a, b) => (b.state.completedAt || b.state.updatedAt || 0) - (a.state.completedAt || a.state.updatedAt || 0));
    return items;
  }

  /**
   * Copies the canonical anime title to clipboard.
   */
  async copyTitle(animeId, format = 'CANONICAL') {
    const anime = await this.metadataProvider.getAnimeById(animeId);
    if (!anime) {
      throw new Error(`Anime with ID "${animeId}" not found.`);
    }
    let titleToCopy = anime.title;
    if (format === 'ENGLISH' && anime.titles.english) {
      titleToCopy = anime.titles.english;
    } else if (format === 'ROMAJI' && anime.titles.romaji) {
      titleToCopy = anime.titles.romaji;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(titleToCopy);
      } catch {
        // Fallback
      }
    }
    await this.tasteService.recordInteraction({
      animeId,
      type: 'COPY_TITLE',
      metadata: {
        copiedTitle: titleToCopy
      }
    });
    return titleToCopy;
  }

  /**
   * Refreshes recommendations on demand (creates a new snapshot).
   */
  async refreshRecommendations(limit = 10) {
    const snapshot = await this.generateNewHomeSnapshot(limit);
    return snapshot.recommendations;
  }
}