const ANILIST_GRAPHQL_ENDPOINT = 'https://graphql.anilist.co';
const SEARCH_ANILIST_QUERY = `
query ($search: String, $genre_in: [String], $format_in: [MediaFormat], $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      total
      currentPage
      hasNextPage
    }
    media(search: $search, genre_in: $genre_in, format_in: $format_in, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id
      idMal
      title {
        romaji
        english
        native
        userPreferred
      }
      synonyms
      genres
      tags {
        name
        rank
        category
      }
      format
      status
      episodes
      season
      seasonYear
      startDate { year month day }
      endDate { year month day }
      averageScore
      meanScore
      popularity
      description
      coverImage {
        extraLarge
        large
        medium
      }
      bannerImage
      relations {
        edges {
          relationType
          node {
            id
            idMal
            title {
              romaji
              english
              userPreferred
            }
            format
            status
            episodes
            seasonYear
          }
        }
      }
    }
  }
}
`;
const GET_ANILIST_MEDIA_QUERY = `
query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    idMal
    title {
      romaji
      english
      native
      userPreferred
    }
    synonyms
    genres
    tags {
      name
      rank
      category
    }
    format
    status
    episodes
    season
    seasonYear
    startDate { year month day }
    endDate { year month day }
    averageScore
    meanScore
    popularity
    description
    coverImage {
      extraLarge
      large
      medium
    }
    bannerImage
    relations {
      edges {
        relationType
        node {
          id
          idMal
          title {
            romaji
            english
            userPreferred
          }
          format
          status
          episodes
          seasonYear
        }
      }
    }
  }
}
`;
export class AniListProvider {
  providerName = 'AniListProvider';
  cache = new Map();
  constructor(customFetch) {
    this.fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
  }
  async getAnimeById(id) {
    if (this.cache.has(id)) {
      return this.cache.get(id);
    }
    const anilistNumericId = this.parseNumericId(id);
    if (!anilistNumericId) {
      return null;
    }
    try {
      const data = await this.executeGraphQL(GET_ANILIST_MEDIA_QUERY, {
        id: anilistNumericId
      });
      if (data?.Media) {
        const anime = this.transformMedia(data.Media);
        this.cache.set(anime.id, anime);
        return anime;
      }
    } catch (err) {
      console.warn(`[AniListProvider] Failed to fetch ID ${id}:`, err);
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
    const limit = options.limit ?? 25;

    // Check if offline
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return [];
    }
    if (!this.fetchFn) {
      return [];
    }
    const variables = {
      page: 1,
      perPage: limit
    };
    if (cleanQuery.length > 0) {
      variables.search = cleanQuery;
    }
    if (options.genres && options.genres.length > 0) {
      variables.genre_in = options.genres;
    }
    const formats = options.formats || options.types;
    if (formats && formats.length > 0) {
      variables.format_in = formats.map(f => this.mapFormatToAniList(f)).filter(Boolean);
    }
    try {
      const data = await this.executeGraphQL(SEARCH_ANILIST_QUERY, variables);
      const mediaList = data?.Page?.media || [];
      const results = mediaList.map(m => {
        const anime = this.transformMedia(m);
        this.cache.set(anime.id, anime);
        return anime;
      });
      return results;
    } catch (err) {
      console.warn('[AniListProvider] Search failed:', err);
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
    return this.searchAnime('', {
      genres: anime.genres.slice(0, 2),
      limit
    });
  }
  parseNumericId(id) {
    if (/^\d+$/.test(id)) {
      return parseInt(id, 10);
    }
    const match = id.match(/^anilist-(\d+)$/i);
    if (match) {
      return parseInt(match[1], 10);
    }
    return null;
  }
  async executeGraphQL(query, variables) {
    if (!this.fetchFn) {
      throw new Error('Fetch API is not available.');
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const response = await this.fetchFn(ANILIST_GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          query,
          variables
        }),
        signal: controller?.signal
      });
      if (timeoutId) clearTimeout(timeoutId);
      if (!response.ok) {
        throw new Error(`AniList API HTTP ${response.status}: ${response.statusText}`);
      }
      const json = await response.json();
      if (json.errors && json.errors.length > 0) {
        throw new Error(`AniList GraphQL Error: ${json.errors[0].message}`);
      }
      return json.data;
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      throw err;
    }
  }
  transformMedia(media) {
    const canonicalTitle = media.title?.userPreferred || media.title?.english || media.title?.romaji || 'Unknown Title';
    const cleanSynopsis = (media.description || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').trim();
    const format = this.mapAniListFormat(media.format);
    const releaseStatus = this.mapAniListStatus(media.status);
    const scoreVal = media.averageScore ? media.averageScore / 10 : media.meanScore ? media.meanScore / 10 : 7.5;
    const popularityScore = Math.min(1.0, Math.max(0.1, (media.popularity || 5000) / 200000));

    // Extract themes & tags
    const themes = [];
    const tags = [];
    if (Array.isArray(media.tags)) {
      for (const t of media.tags) {
        if (t.rank >= 40) {
          tags.push(t.name);
          if (t.category === 'Theme' || t.category === 'Setting') {
            themes.push(t.name);
          }
        }
      }
    }

    // Build season info if relations exist or for this media
    const seasons = [];
    if (media.relations?.edges && Array.isArray(media.relations.edges)) {
      let seasonIdx = 1;
      // Self as season 1 or appropriate
      seasons.push({
        seasonNumber: 1,
        title: canonicalTitle,
        episodes: media.episodes || 12,
        releaseStatus,
        year: media.seasonYear || media.startDate?.year,
        season: media.season
      });
      for (const edge of media.relations.edges) {
        if (edge.relationType === 'SEQUEL' || edge.relationType === 'PREQUEL' || edge.relationType === 'SIDE_STORY') {
          seasonIdx++;
          const relNode = edge.node;
          seasons.push({
            seasonNumber: seasonIdx,
            title: relNode.title?.userPreferred || relNode.title?.english || relNode.title?.romaji || `Season ${seasonIdx}`,
            episodes: relNode.episodes || 12,
            releaseStatus: this.mapAniListStatus(relNode.status),
            year: relNode.seasonYear
          });
        }
      }
    }
    const canonicalId = `anilist-${media.id}`;
    return {
      id: canonicalId,
      animeSenseId: canonicalId,
      anilistId: media.id,
      malId: media.idMal || undefined,
      providerIds: {
        anilist: media.id,
        mal: media.idMal || undefined
      },
      title: canonicalTitle,
      titles: {
        canonical: canonicalTitle,
        romaji: media.title?.romaji,
        english: media.title?.english,
        native: media.title?.native,
        synonyms: Array.isArray(media.synonyms) ? media.synonyms : []
      },
      synonyms: Array.isArray(media.synonyms) ? media.synonyms : [],
      synopsis: cleanSynopsis || 'No synopsis available.',
      genres: Array.isArray(media.genres) ? media.genres : [],
      themes: themes.length > 0 ? themes : ['Action'],
      tags: tags.length > 0 ? tags : ['Anime'],
      storyFeatures: {
        worldBuilding: 0.7,
        characterDriven: 0.7,
        pacing: 'MODERATE',
        tone: 'BALANCED',
        complexity: 'MEDIUM'
      },
      episodes: media.episodes || (releaseStatus === 'UPCOMING' ? 0 : 12),
      season: media.season,
      year: media.seasonYear || media.startDate?.year,
      format,
      type: format,
      studio: 'Animation Studio',
      scores: {
        globalScore: scoreVal,
        popularityScore,
        voteCount: media.popularity || 1000
      },
      coverImage: media.coverImage?.large || media.coverImage?.medium,
      bannerImage: media.bannerImage,
      releaseStatus,
      status: releaseStatus,
      seasons: seasons.length > 1 ? seasons : undefined,
      externalUrls: {
        anilist: `https://anilist.co/anime/${media.id}`,
        mal: media.idMal ? `https://myanimelist.net/anime/${media.idMal}` : undefined
      }
    };
  }
  mapAniListFormat(format) {
    switch (format) {
      case 'MOVIE':
        return 'MOVIE';
      case 'OVA':
        return 'OVA';
      case 'ONA':
        return 'ONA';
      case 'SPECIAL':
      case 'MUSIC':
        return 'SPECIAL';
      case 'TV':
      case 'TV_SHORT':
      default:
        return 'TV';
    }
  }
  mapFormatToAniList(format) {
    switch (format) {
      case 'MOVIE':
        return 'MOVIE';
      case 'OVA':
        return 'OVA';
      case 'ONA':
        return 'ONA';
      case 'SPECIAL':
        return 'SPECIAL';
      case 'TV':
      default:
        return 'TV';
    }
  }
  mapAniListStatus(status) {
    switch (status) {
      case 'RELEASING':
        return 'ONGOING';
      case 'NOT_YET_RELEASED':
        return 'UPCOMING';
      case 'CANCELLED':
      case 'FINISHED':
      default:
        return 'COMPLETED';
    }
  }
}