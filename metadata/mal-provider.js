const JIKAN_BASE_URL = 'https://api.jikan.moe/v4';
export class MALProvider {
  providerName = 'MALProvider';
  cache = new Map();
  constructor(customFetch) {
    this.fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
  }
  async getAnimeById(id) {
    if (this.cache.has(id)) {
      return this.cache.get(id);
    }
    const malNumericId = this.parseNumericId(id);
    if (!malNumericId || !this.fetchFn) {
      return null;
    }
    try {
      const resp = await this.fetchFn(`${JIKAN_BASE_URL}/anime/${malNumericId}/full`);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data?.data) {
        const anime = this.transformJikanAnime(data.data);
        this.cache.set(anime.id, anime);
        return anime;
      }
    } catch (err) {
      console.warn(`[MALProvider] Failed to fetch ID ${id}:`, err);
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
    return Array.from(this.cache.values());
  }
  async searchAnime(query, options = {}) {
    const cleanQuery = query.trim();
    if (!cleanQuery || !this.fetchFn) {
      return [];
    }
    const limit = options.limit ?? 20;
    const url = new URL(`${JIKAN_BASE_URL}/anime`);
    url.searchParams.set('q', cleanQuery);
    url.searchParams.set('limit', String(limit));
    try {
      const resp = await this.fetchFn(url.toString());
      if (!resp.ok) return [];
      const data = await resp.json();
      const list = data?.data || [];
      return list.map(item => {
        const anime = this.transformJikanAnime(item);
        this.cache.set(anime.id, anime);
        return anime;
      });
    } catch (err) {
      console.warn('[MALProvider] Search failed:', err);
      return [];
    }
  }
  async getAnimeByGenres(genres) {
    return this.searchAnime('', {
      genres,
      limit: 20
    });
  }
  async getAnimeByThemes(themes) {
    return this.searchAnime('', {
      themes,
      limit: 20
    });
  }
  async findSimilarCandidates(animeId, limit = 5) {
    const anime = await this.getAnimeById(animeId);
    if (!anime) return [];
    return this.searchAnime(anime.title, {
      limit
    });
  }
  parseNumericId(id) {
    if (/^\d+$/.test(id)) {
      return parseInt(id, 10);
    }
    const match = id.match(/^mal-(\d+)$/i);
    if (match) {
      return parseInt(match[1], 10);
    }
    return null;
  }
  transformJikanAnime(item) {
    const canonicalId = `mal-${item.mal_id}`;
    const canonicalTitle = item.title || item.title_english || 'Unknown Title';
    const cleanSynopsis = (item.synopsis || '').trim();
    let format = 'TV';
    const typeUpper = (item.type || '').toUpperCase();
    if (typeUpper === 'MOVIE') format = 'MOVIE';else if (typeUpper === 'OVA') format = 'OVA';else if (typeUpper === 'ONA') format = 'ONA';else if (typeUpper === 'SPECIAL' || typeUpper === 'MUSIC') format = 'SPECIAL';
    let releaseStatus = 'COMPLETED';
    const statusUpper = (item.status || '').toUpperCase();
    if (statusUpper.includes('AIRING') || statusUpper.includes('CURRENTLY')) releaseStatus = 'ONGOING';else if (statusUpper.includes('NOT YET') || statusUpper.includes('UPCOMING')) releaseStatus = 'UPCOMING';
    const genres = Array.isArray(item.genres) ? item.genres.map(g => g.name) : [];
    const themes = Array.isArray(item.themes) ? item.themes.map(t => t.name) : ['Action'];
    return {
      id: canonicalId,
      animeSenseId: canonicalId,
      malId: item.mal_id,
      providerIds: {
        mal: item.mal_id
      },
      title: canonicalTitle,
      titles: {
        canonical: canonicalTitle,
        romaji: item.title_japanese || item.title,
        english: item.title_english,
        native: item.title_japanese,
        synonyms: Array.isArray(item.title_synonyms) ? item.title_synonyms : []
      },
      synonyms: Array.isArray(item.title_synonyms) ? item.title_synonyms : [],
      synopsis: cleanSynopsis || 'No synopsis available.',
      genres,
      themes,
      tags: ['Anime'],
      storyFeatures: {
        worldBuilding: 0.7,
        characterDriven: 0.7,
        pacing: 'MODERATE',
        tone: 'BALANCED',
        complexity: 'MEDIUM'
      },
      episodes: item.episodes || (releaseStatus === 'UPCOMING' ? 0 : 12),
      season: item.season?.toUpperCase() || undefined,
      year: item.year || item.aired?.prop?.from?.year,
      format,
      type: format,
      scores: {
        globalScore: item.score || 7.5,
        popularityScore: Math.min(1.0, (item.members || 5000) / 200000),
        voteCount: item.scored_by || 1000
      },
      coverImage: item.images?.jpg?.large_image_url || item.images?.jpg?.image_url,
      releaseStatus,
      status: releaseStatus,
      externalUrls: {
        mal: item.url || `https://myanimelist.net/anime/${item.mal_id}`
      }
    };
  }
}