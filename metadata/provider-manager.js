import { StaticMetadataProvider } from './static-provider.js';
import { AniListProvider } from './anilist-provider.js';
import { normalizeSearchText } from '../utils/search-matcher.js';
export class ProviderManager {
  providerName = 'ProviderManager';
  constructor(staticProvider, aniListProvider, storageService, malProvider) {
    this.staticProvider = staticProvider || new StaticMetadataProvider();
    this.aniListProvider = aniListProvider || new AniListProvider();
    this.storageService = storageService;
    this.malProvider = malProvider;
  }
  setStorageService(storage) {
    this.storageService = storage;
  }
  getStaticProvider() {
    return this.staticProvider;
  }
  getAniListProvider() {
    return this.aniListProvider;
  }
  async getAnimeById(id) {
    // 1. Check bundled static catalog first
    const staticAnime = await this.staticProvider.getAnimeById(id);
    if (staticAnime) return staticAnime;

    // 2. Check storage for cached/saved custom anime
    if (this.storageService) {
      const customAnime = await this.storageService.getCustomAnime(id);
      if (customAnime) return customAnime;
    }

    // 3. Check AniList provider if applicable
    if (id.startsWith('anilist-') || /^\d+$/.test(id)) {
      const liveAnime = await this.aniListProvider.getAnimeById(id);
      if (liveAnime) {
        if (this.storageService) {
          await this.storageService.saveCustomAnime(liveAnime);
        }
        return liveAnime;
      }
    }

    // 4. Check MAL provider if applicable
    if (id.startsWith('mal-') && this.malProvider) {
      const malAnime = await this.malProvider.getAnimeById(id);
      if (malAnime) {
        if (this.storageService) {
          await this.storageService.saveCustomAnime(malAnime);
        }
        return malAnime;
      }
    }
    return null;
  }
  async getAnimeByIds(ids) {
    const results = [];
    for (const id of ids) {
      const anime = await this.getAnimeById(id);
      if (anime) results.push(anime);
    }
    return results;
  }
  async getAllAnime() {
    const staticAnime = await this.staticProvider.getAllAnime();
    if (this.storageService) {
      const customAnime = await this.storageService.getAllCustomAnime();
      const existingIds = new Set(staticAnime.map(a => a.id));
      for (const custom of customAnime) {
        if (!existingIds.has(custom.id)) {
          staticAnime.push(custom);
          existingIds.add(custom.id);
        }
      }
    }
    return staticAnime;
  }
  async searchAnime(query, options = {}) {
    const cleanQuery = query.trim();
    const limit = options.limit ?? 50;

    // 1. Local catalog search (Always available offline & instant)
    const localResults = await this.staticProvider.searchAnime(cleanQuery, options);

    // 2. If provider is explicitly 'static' or offline or empty query, return local
    if (options.provider === 'static' || !cleanQuery || typeof navigator !== 'undefined' && navigator.onLine === false) {
      return localResults.slice(0, limit);
    }

    // 3. Live search via online providers (AniList)
    let onlineResults = [];
    try {
      onlineResults = await this.aniListProvider.searchAnime(cleanQuery, options);
    } catch (err) {
      console.warn('[ProviderManager] Online search failed, using local fallback:', err);
    }

    // 4. Merge and deduplicate
    // Local catalog entries take precedence for canonical matching and rich feature data
    const localTitleNorms = new Set();
    const localIds = new Set();
    for (const item of localResults) {
      localIds.add(item.id);
      localTitleNorms.add(normalizeSearchText(item.title));
      if (item.titles.english) localTitleNorms.add(normalizeSearchText(item.titles.english));
      if (item.titles.romaji) localTitleNorms.add(normalizeSearchText(item.titles.romaji));
    }
    const merged = [...localResults];
    for (const onlineItem of onlineResults) {
      const normOnlineTitle = normalizeSearchText(onlineItem.title);
      const normOnlineRomaji = onlineItem.titles.romaji ? normalizeSearchText(onlineItem.titles.romaji) : '';
      const normOnlineEng = onlineItem.titles.english ? normalizeSearchText(onlineItem.titles.english) : '';
      const isDuplicate = localIds.has(onlineItem.id) || localTitleNorms.has(normOnlineTitle) || normOnlineRomaji && localTitleNorms.has(normOnlineRomaji) || normOnlineEng && localTitleNorms.has(normOnlineEng);
      if (!isDuplicate) {
        merged.push(onlineItem);
        // Persist discovered external anime metadata so it's available in user's library/bookmarks
        if (this.storageService) {
          this.storageService.saveCustomAnime(onlineItem).catch(() => {});
        }
      }
    }
    return merged.slice(0, limit);
  }
  async getAnimeByGenres(genres) {
    return this.staticProvider.getAnimeByGenres(genres);
  }
  async getAnimeByThemes(themes) {
    return this.staticProvider.getAnimeByThemes(themes);
  }
  async findSimilarCandidates(animeId, limit = 5) {
    return this.staticProvider.findSimilarCandidates(animeId, limit);
  }
}