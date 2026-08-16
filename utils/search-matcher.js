/**
 * Normalizes text for search matching:
 * - Converts to lowercase
 * - Replaces punctuation, symbols, and special characters with spaces
 * - Collapses multiple whitespace characters to single spaces
 * - Trims leading and trailing spaces
 */
export function normalizeSearchText(text) {
  if (!text) return '';
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove diacritics
  .replace(/[^a-z0-9\s]/g, ' ') // replace non-alphanumeric with space
  .replace(/\s+/g, ' ') // collapse spaces
  .trim();
}

/**
 * Generates simple acronym from a title (e.g., "Fullmetal Alchemist Brotherhood" -> "fmab")
 */
export function generateAcronym(text) {
  const words = normalizeSearchText(text).split(' ').filter(Boolean);
  if (words.length <= 1) return '';
  return words.map(w => w[0]).join('');
}

/**
 * Evaluates whether an anime matches a search query using comprehensive normalized matching.
 * Checks:
 * - Canonical title
 * - English title
 * - Romaji title
 * - Native title (Japanese / Kanji / Kana / Hangul)
 * - Synonyms
 * - Acronyms & community aliases
 * - Genres and Themes
 */
export function matchesAnimeQuery(anime, rawQuery) {
  const cleanQuery = rawQuery.trim();
  if (!cleanQuery) return true;
  const normalizedQuery = normalizeSearchText(cleanQuery);
  const rawQueryLower = cleanQuery.toLowerCase();

  // 1. Direct raw substring checks (case-insensitive)
  if (anime.title.toLowerCase().includes(rawQueryLower)) return true;
  if (anime.titles.canonical.toLowerCase().includes(rawQueryLower)) return true;
  if (anime.titles.english && anime.titles.english.toLowerCase().includes(rawQueryLower)) return true;
  if (anime.titles.romaji && anime.titles.romaji.toLowerCase().includes(rawQueryLower)) return true;
  if (anime.titles.native && anime.titles.native.includes(cleanQuery)) return true;
  if (anime.titles.synonyms.some(s => s.toLowerCase().includes(rawQueryLower))) return true;

  // 2. Normalized punctuation/whitespace-agnostic checks
  if (normalizedQuery.length > 0) {
    const normCanonical = normalizeSearchText(anime.title);
    if (normCanonical.includes(normalizedQuery)) return true;
    if (anime.titles.english && normalizeSearchText(anime.titles.english).includes(normalizedQuery)) return true;
    if (anime.titles.romaji && normalizeSearchText(anime.titles.romaji).includes(normalizedQuery)) return true;
    for (const syn of anime.titles.synonyms) {
      if (normalizeSearchText(syn).includes(normalizedQuery)) return true;
    }

    // 3. Acronym checks (e.g. FMAB, HXH, PMMM, BTR, AOT, SNG)
    const canonicalAcronym = generateAcronym(anime.title);
    if (canonicalAcronym && (canonicalAcronym === normalizedQuery || canonicalAcronym.includes(normalizedQuery))) {
      return true;
    }
    if (anime.titles.english) {
      const englishAcronym = generateAcronym(anime.titles.english);
      if (englishAcronym && (englishAcronym === normalizedQuery || englishAcronym.includes(normalizedQuery))) {
        return true;
      }
    }
    if (anime.titles.romaji) {
      const romajiAcronym = generateAcronym(anime.titles.romaji);
      if (romajiAcronym && (romajiAcronym === normalizedQuery || romajiAcronym.includes(normalizedQuery))) {
        return true;
      }
    }

    // 4. Token-based word overlap
    const queryTokens = normalizedQuery.split(' ').filter(t => t.length > 1);
    if (queryTokens.length > 1) {
      const allText = [normCanonical, anime.titles.english ? normalizeSearchText(anime.titles.english) : '', anime.titles.romaji ? normalizeSearchText(anime.titles.romaji) : '', ...anime.titles.synonyms.map(normalizeSearchText)].join(' ');
      if (queryTokens.every(token => allText.includes(token))) {
        return true;
      }
    }

    // 5. Genre / Theme matching
    if (anime.genres.some(g => normalizeSearchText(g).includes(normalizedQuery))) return true;
    if (anime.themes.some(t => normalizeSearchText(t).includes(normalizedQuery))) return true;
    if (anime.tags && anime.tags.some(tg => normalizeSearchText(tg).includes(normalizedQuery))) return true;
  }
  return false;
}