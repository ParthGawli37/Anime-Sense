import { STATIC_ANIME_CATALOG } from '../data/index.js';
import { matchesAnimeQuery } from '../utils/search-matcher.js';
export class StaticMetadataProvider {
  providerName = 'StaticMetadataProvider';
  animeMap = new Map();
  genreIndex = new Map();
  themeIndex = new Map();
  constructor(customCatalog) {
    const catalog = customCatalog || STATIC_ANIME_CATALOG;
    this.initCatalog(catalog);
  }
  initCatalog(catalog) {
    this.animeMap.clear();
    this.genreIndex.clear();
    this.themeIndex.clear();
    for (const anime of catalog) {
      // Ensure normalized aliases exist
      const normalizedAnime = {
        ...anime,
        animeSenseId: anime.id,
        format: anime.format || 'TV',
        type: anime.format || 'TV',
        releaseStatus: anime.releaseStatus || 'COMPLETED',
        status: anime.releaseStatus || 'COMPLETED',
        synonyms: anime.titles?.synonyms || anime.synonyms || []
      };
      this.animeMap.set(anime.id, normalizedAnime);

      // Index genres (case-insensitive)
      for (const g of anime.genres) {
        const key = g.toLowerCase();
        if (!this.genreIndex.has(key)) {
          this.genreIndex.set(key, new Set());
        }
        this.genreIndex.get(key).add(anime.id);
      }

      // Index themes (case-insensitive)
      for (const t of anime.themes) {
        const key = t.toLowerCase();
        if (!this.themeIndex.has(key)) {
          this.themeIndex.set(key, new Set());
        }
        this.themeIndex.get(key).add(anime.id);
      }
    }
  }
  async getAnimeById(id) {
    return this.animeMap.get(id) || null;
  }
  async getAnimeByIds(ids) {
    const results = [];
    for (const id of ids) {
      const item = this.animeMap.get(id);
      if (item) results.push(item);
    }
    return results;
  }
  async getAllAnime() {
    return Array.from(this.animeMap.values());
  }
  async searchAnime(query, options = {}) {
    const cleanQuery = query.trim();
    const limit = options.limit ?? 100;
    const offset = options.offset ?? 0;
    let candidates = Array.from(this.animeMap.values());
    if (cleanQuery.length > 0) {
      candidates = candidates.filter(anime => matchesAnimeQuery(anime, cleanQuery));
    }

    // Genre filtering
    if (options.genres && options.genres.length > 0) {
      const reqGenres = options.genres.map(g => g.toLowerCase());
      candidates = candidates.filter(anime => {
        const animeGenres = anime.genres.map(g => g.toLowerCase());
        if (options.matchAllGenres === false) {
          // Explicit OR semantics
          return reqGenres.some(rg => animeGenres.includes(rg));
        }
        // Default AND semantics (matches all specified genres)
        return reqGenres.every(rg => animeGenres.includes(rg));
      });
    }

    // Theme filtering
    if (options.themes && options.themes.length > 0) {
      const reqThemes = options.themes.map(t => t.toLowerCase());
      candidates = candidates.filter(anime => {
        const animeThemes = anime.themes.map(t => t.toLowerCase());
        return reqThemes.every(rt => animeThemes.includes(rt));
      });
    }

    // Format / Type filtering
    const formats = options.formats || options.types;
    if (formats && formats.length > 0) {
      const allowedFormats = new Set(formats.map(f => f.toUpperCase()));
      candidates = candidates.filter(anime => {
        const animeFormat = (anime.format || anime.type || 'TV').toUpperCase();
        return allowedFormats.has(animeFormat);
      });
    }

    // Release Status filtering
    if (options.releaseStatuses && options.releaseStatuses.length > 0) {
      const allowedStatuses = new Set(options.releaseStatuses);
      candidates = candidates.filter(anime => {
        const animeStatus = anime.releaseStatus || anime.status || 'COMPLETED';
        return allowedStatuses.has(animeStatus);
      });
    }
    if (options.minScore !== undefined) {
      candidates = candidates.filter(anime => (anime.scores?.globalScore ?? 0) >= options.minScore);
    }
    return candidates.slice(offset, offset + limit);
  }
  async getAnimeByGenres(genres) {
    if (genres.length === 0) return [];
    const idSets = genres.map(g => this.genreIndex.get(g.toLowerCase())).filter(set => set !== undefined);
    if (idSets.length === 0) return [];

    // Union of matches
    const combinedIds = new Set();
    for (const set of idSets) {
      for (const id of set) {
        combinedIds.add(id);
      }
    }
    return this.getAnimeByIds(Array.from(combinedIds));
  }
  async getAnimeByThemes(themes) {
    if (themes.length === 0) return [];
    const idSets = themes.map(t => this.themeIndex.get(t.toLowerCase())).filter(set => set !== undefined);
    if (idSets.length === 0) return [];
    const combinedIds = new Set();
    for (const set of idSets) {
      for (const id of set) {
        combinedIds.add(id);
      }
    }
    return this.getAnimeByIds(Array.from(combinedIds));
  }
  async findSimilarCandidates(animeId, limit = 5) {
    const target = this.animeMap.get(animeId);
    if (!target) return [];

    // Priority to explicitly related anime IDs
    const relatedIds = target.relatedAnimeIds || [];
    const relatedList = await this.getAnimeByIds(relatedIds);
    if (relatedList.length >= limit) {
      return relatedList.slice(0, limit);
    }

    // Otherwise score candidates based on shared genres and themes
    const targetGenres = new Set(target.genres.map(g => g.toLowerCase()));
    const targetThemes = new Set(target.themes.map(t => t.toLowerCase()));
    const scored = [];
    for (const [id, anime] of this.animeMap) {
      if (id === animeId || relatedIds.includes(id)) continue;
      let score = 0;
      for (const g of anime.genres) {
        if (targetGenres.has(g.toLowerCase())) score += 2;
      }
      for (const t of anime.themes) {
        if (targetThemes.has(t.toLowerCase())) score += 3;
      }
      if (score > 0) {
        scored.push({
          anime,
          score
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    const additional = scored.slice(0, limit - relatedList.length).map(s => s.anime);
    return [...relatedList, ...additional];
  }
}