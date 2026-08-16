import { CANONICAL_GENRES } from '../../config/taxonomy.js';
import { showToast, escapeHtml, renderEmojiRatingHtml, EMOJI_RATING_OPTIONS, renderProviderLinksHtml } from './ui-helpers.js';
export { CANONICAL_GENRES as CATALOG_GENRES };
export const SEARCH_TYPES = [{
  id: 'ALL',
  label: 'All Types'
}, {
  id: 'TV',
  label: 'TV',
  format: 'TV'
}, {
  id: 'MOVIE',
  label: 'Movie',
  format: 'MOVIE'
}, {
  id: 'OVA',
  label: 'OVA',
  format: 'OVA'
}, {
  id: 'ONA',
  label: 'ONA',
  format: 'ONA'
}, {
  id: 'SPECIAL',
  label: 'Special',
  format: 'SPECIAL'
}];
export class SearchView {
  currentQuery = '';
  selectedGenres = new Set();
  selectedType = 'ALL';
  expandedAnimeIds = new Set();
  searchRequestId = 0;
  debounceTimer = null;
  isStructureBuilt = false;
  constructor(container, metadataProvider, libraryService, storage, onStateChange) {
    this.container = container;
    this.metadataProvider = metadataProvider;
    this.libraryService = libraryService;
    this.storage = storage;
    this.onStateChange = onStateChange;
  }

  /**
   * Main render entry point.
   */
  async render() {
    const existingInput = this.container.querySelector?.('#catalog-search-input');
    if (!this.isStructureBuilt || !existingInput) {
      this.buildDomStructure();
    }
    await this.performSearchAndUpdateResults();
  }

  /**
   * Builds the permanent DOM skeleton: Search Header, Input, Type pills, Genre pills, and Results Container.
   */
  buildDomStructure() {
    const typePillsHtml = SEARCH_TYPES.map(t => {
      const isSelected = this.selectedType === t.id;
      return `<button type="button" class="type-pill-btn ${isSelected ? 'active' : ''}" data-type="${t.id}">${escapeHtml(t.label)}</button>`;
    }).join('');
    const genrePillsHtml = CANONICAL_GENRES.map(g => {
      const isSelected = this.selectedGenres.has(g);
      return `<button type="button" class="genre-pill-btn ${isSelected ? 'active' : ''}" data-genre="${escapeHtml(g)}">${escapeHtml(g)}</button>`;
    }).join('');
    this.container.innerHTML = `
      <div class="search-header">
        <h2 class="section-title">Search Catalog</h2>
        <div class="search-input-group">
          <input
            type="text"
            id="catalog-search-input"
            class="input-control"
            placeholder="Search by title, Romaji, English, character, acronym..."
            value="${escapeHtml(this.currentQuery)}"
            aria-label="Search catalog"
            autocomplete="off"
            spellcheck="false"
          />
        </div>

        <div class="type-filter-bar">
          ${typePillsHtml}
        </div>

        <div class="genre-filter-header">
          <span id="genre-filter-count-label">Filter by Genre (${this.selectedGenres.size} selected):</span>
          <button type="button" id="clear-genres-btn" class="clear-genres-btn ${this.selectedGenres.size > 0 ? '' : 'hidden'}">Clear Filters</button>
        </div>
        <div class="genre-pill-bar" id="search-genre-pill-bar">
          ${genrePillsHtml}
        </div>
      </div>

      <div class="search-results-meta" id="search-results-meta">
        <span>Searching anime database...</span>
      </div>

      <div class="search-results-list" id="search-results-area">
        <div class="view-loading">
          <div class="spinner"></div>
          <span>Loading anime...</span>
        </div>
      </div>
    `;
    this.isStructureBuilt = true;
    this.attachStaticSearchListeners();
  }

  /**
   * Registers listeners on the permanent search input and filter buttons once.
   */
  attachStaticSearchListeners() {
    const input = this.container.querySelector?.('#catalog-search-input');
    if (input && input.addEventListener) {
      input.addEventListener('input', () => {
        this.currentQuery = input.value;
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          this.performSearchAndUpdateResults();
        }, 280); // 280ms debounce window
      });
    }

    // Type filter pills
    this.container.querySelectorAll?.('.type-pill-btn')?.forEach(btn => {
      btn.addEventListener?.('click', () => {
        const typeId = btn.getAttribute('data-type');
        if (!typeId) return;
        this.selectedType = typeId;
        this.container.querySelectorAll?.('.type-pill-btn')?.forEach(b => {
          b.classList?.toggle('active', b.getAttribute('data-type') === typeId);
        });
        this.performSearchAndUpdateResults();
      });
    });

    // Genre filter pills
    this.container.querySelectorAll?.('.genre-pill-btn')?.forEach(btn => {
      btn.addEventListener?.('click', () => {
        const genre = btn.getAttribute('data-genre');
        if (!genre) return;
        if (this.selectedGenres.has(genre)) {
          this.selectedGenres.delete(genre);
          btn.classList?.remove('active');
        } else {
          this.selectedGenres.add(genre);
          btn.classList?.add('active');
        }
        this.updateGenreLabelAndClearBtn();
        this.performSearchAndUpdateResults();
      });
    });

    // Clear genres button
    const clearBtn = this.container.querySelector?.('#clear-genres-btn');
    clearBtn?.addEventListener?.('click', () => {
      this.selectedGenres.clear();
      this.container.querySelectorAll?.('.genre-pill-btn')?.forEach(b => b.classList?.remove('active'));
      this.updateGenreLabelAndClearBtn();
      this.performSearchAndUpdateResults();
    });
  }
  updateGenreLabelAndClearBtn() {
    const countLabel = this.container.querySelector?.('#genre-filter-count-label');
    if (countLabel) {
      countLabel.textContent = `Filter by Genre (${this.selectedGenres.size} selected):`;
    }
    const clearBtn = this.container.querySelector?.('#clear-genres-btn');
    if (clearBtn) {
      clearBtn.classList?.toggle('hidden', this.selectedGenres.size === 0);
    }
  }

  /**
   * Executes the asynchronous search and updates only the results area.
   */
  async performSearchAndUpdateResults() {
    const requestId = ++this.searchRequestId;
    const resultsArea = this.container.querySelector?.('#search-results-area');
    const metaArea = this.container.querySelector?.('#search-results-meta');

    // Build format filter
    let formats;
    if (this.selectedType !== 'ALL') {
      const matched = SEARCH_TYPES.find(t => t.id === this.selectedType);
      if (matched?.format) {
        formats = [matched.format];
      }
    }
    const searchOptions = {
      genres: this.selectedGenres.size > 0 ? Array.from(this.selectedGenres) : undefined,
      matchAllGenres: false,
      // Broad OR discovery for UI filter pills
      formats,
      types: formats,
      limit: 60
    };
    let results = [];
    try {
      if (this.currentQuery.trim()) {
        results = await this.metadataProvider.searchAnime(this.currentQuery, searchOptions);
      } else {
        results = await this.metadataProvider.searchAnime('', searchOptions);
      }
    } catch (err) {
      console.warn('[SearchView] Provider search error:', err);
      results = await this.metadataProvider.getAllAnime();
    }

    // Stale request check: discard if newer query has already been dispatched
    if (requestId !== this.searchRequestId) {
      return;
    }
    const userStates = await this.storage.getUserAnimeStates();
    const cardsHtml = results.map(anime => {
      const state = userStates[anime.id];
      const userStatus = state?.status || 'NONE';
      const isCompleted = userStatus === 'COMPLETED';
      const isBookmarked = state?.bookmarked === true;
      const ratingVal = state?.userRating || 0;
      const isExpanded = this.expandedAnimeIds.has(anime.id);
      const hasMultipleSeasons = anime.seasons && anime.seasons.length > 1;

      // Release Status Badge
      const releaseStatus = anime.releaseStatus || anime.status || 'COMPLETED';
      let releaseBadgeClass = 'badge-release-completed';
      let releaseBadgeText = '🔵 Completed';
      if (releaseStatus === 'ONGOING') {
        releaseBadgeClass = 'badge-release-ongoing';
        releaseBadgeText = '🟢 Ongoing';
      } else if (releaseStatus === 'UPCOMING') {
        releaseBadgeClass = 'badge-release-upcoming';
        releaseBadgeText = '🟡 Upcoming';
      }

      // User Watching / Bookmark Status Badges
      let userBadgesHtml = '';
      if (isBookmarked) {
        userBadgesHtml += `<span class="badge badge-bookmarked">🔖 Bookmarked</span>`;
      }
      if (isCompleted) {
        userBadgesHtml += `<span class="badge badge-completed">✓ Completed</span>`;
      } else if (userStatus === 'WATCHING') {
        userBadgesHtml += `<span class="badge badge-watching">▶ Watching</span>`;
      } else if (userStatus === 'PLANNED') {
        userBadgesHtml += `<span class="badge badge-planned">📋 Planned</span>`;
      } else if (userStatus === 'CAUGHT_UP') {
        userBadgesHtml += `<span class="badge badge-caught-up">✓ Caught Up</span>`;
      }
      const genresHtml = anime.genres.slice(0, 3).map(g => `<span class="tag tag-genre">${escapeHtml(g)}</span>`).join('');
      const altTitle = anime.titles?.english || anime.titles?.romaji || '';
      const providerLinksHtml = renderProviderLinksHtml(anime);

      // Multi-season breakdown
      let seasonsListHtml = '';
      if (hasMultipleSeasons && isExpanded) {
        const seasonItems = anime.seasons.map(s => {
          const seasonProg = state?.seasonProgress?.[s.seasonNumber];
          const sStatus = seasonProg?.status || (isCompleted ? 'COMPLETED' : 'NONE');
          const sReleaseText = s.releaseStatus === 'ONGOING' ? '🟢 Ongoing' : s.releaseStatus === 'UPCOMING' ? '🟡 Upcoming' : '🔵 Completed';
          let actionBtnHtml = '';
          if (s.releaseStatus === 'UPCOMING') {
            const isPlanned = sStatus === 'PLANNED';
            actionBtnHtml = `
                <button type="button" class="btn ${isPlanned ? 'btn-secondary' : 'btn-primary'} btn-xs season-plan-btn" data-anime-id="${escapeHtml(anime.id)}" data-season="${s.seasonNumber}">
                  ${isPlanned ? '📋 Planned' : '＋ Plan'}
                </button>
              `;
          } else if (s.releaseStatus === 'ONGOING') {
            const isCaughtUp = sStatus === 'CAUGHT_UP' || sStatus === 'COMPLETED';
            actionBtnHtml = `
                <button type="button" class="btn ${isCaughtUp ? 'btn-secondary' : 'btn-primary'} btn-xs season-caught-up-btn" data-anime-id="${escapeHtml(anime.id)}" data-season="${s.seasonNumber}">
                  ${isCaughtUp ? '✓ Caught Up' : '✓ Caught Up'}
                </button>
              `;
          } else {
            const isSeasonComp = sStatus === 'COMPLETED';
            actionBtnHtml = `
                <button type="button" class="btn ${isSeasonComp ? 'btn-secondary' : 'btn-primary'} btn-xs season-complete-btn" data-anime-id="${escapeHtml(anime.id)}" data-season="${s.seasonNumber}">
                  ${isSeasonComp ? '✓ Completed' : '✓ Complete'}
                </button>
              `;
          }
          return `
              <div class="season-row">
                <div class="season-info">
                  <span class="season-name">Season ${s.seasonNumber}: ${escapeHtml(s.title || `Season ${s.seasonNumber}`)}</span>
                  <span class="season-ep-count">${s.episodes} Ep • ${sReleaseText}</span>
                </div>
                <div class="season-actions">
                  ${actionBtnHtml}
                </div>
              </div>
            `;
        }).join('');
        seasonsListHtml = `
            <div class="seasons-panel">
              <div class="seasons-panel-header">Seasons & Arcs (${anime.seasons.length} Total):</div>
              ${seasonItems}
            </div>
          `;
      }
      return `
          <div class="search-result-card" data-anime-id="${escapeHtml(anime.id)}">
            <div class="search-card-main">
              <div class="search-title-row">
                <div class="title-with-status">
                  <h3 class="anime-title">${escapeHtml(anime.title)}</h3>
                  <div class="status-badges-group">
                    <span class="badge ${releaseBadgeClass}">${releaseBadgeText}</span>
                    ${userBadgesHtml}
                  </div>
                </div>
              </div>
              ${altTitle && altTitle !== anime.title ? `<div class="anime-subtitle">${escapeHtml(altTitle)}</div>` : ''}
              <div class="anime-meta">
                <span>${escapeHtml(anime.format || anime.type || 'TV')}</span>
                <span>•</span>
                <span>${anime.episodes} Ep</span>
                <span>•</span>
                <span>★ ${anime.scores?.globalScore?.toFixed(1) || '8.0'}</span>
                ${hasMultipleSeasons ? `<span>•</span><button type="button" class="btn-link toggle-seasons-btn" data-anime-id="${escapeHtml(anime.id)}">${anime.seasons.length} Seasons ${isExpanded ? '▲' : '▼'}</button>` : ''}
              </div>
              <div class="rec-tags">
                ${genresHtml}
              </div>
              ${providerLinksHtml}
              ${seasonsListHtml}
            </div>

            <div class="search-card-footer">
              <div class="rating-wrapper">
                <span class="rating-label">Rate:</span>
                ${renderEmojiRatingHtml(ratingVal, anime.id)}
              </div>
              <div class="action-btn-group">
                <button class="btn ${isBookmarked ? 'btn-secondary' : 'btn-primary'} btn-xs bookmark-search-btn" data-anime-id="${escapeHtml(anime.id)}" title="Bookmark this anime">
                  ${isBookmarked ? '🔖 Bookmarked' : '🔖 Bookmark'}
                </button>
                <button class="btn btn-secondary btn-xs copy-search-btn" data-anime-id="${escapeHtml(anime.id)}" title="Copy Title">
                  📋 Copy
                </button>
                <button class="btn ${isCompleted ? 'btn-secondary' : 'btn-primary'} btn-xs complete-search-btn" data-anime-id="${escapeHtml(anime.id)}">
                  ${isCompleted ? '✓ Completed' : '✓ Mark Complete'}
                </button>
              </div>
            </div>
          </div>
        `;
    }).join('');

    // If in real browser environment with resultsArea
    if (resultsArea) {
      if (metaArea) {
        metaArea.innerHTML = `<span>Found <strong>${results.length}</strong> matching anime</span>`;
      }
      if (results.length === 0) {
        resultsArea.innerHTML = `
          <div class="empty-state">
            <span class="empty-icon">🔍</span>
            <h3>No Anime Found</h3>
            <p>No titles matched your query and filters. Try searching a broader title or selecting different genres.</p>
          </div>
        `;
      } else {
        resultsArea.innerHTML = cardsHtml;
        this.attachCardActionListeners(resultsArea);
      }
    } else {
      // In headless / mock test environment where container.querySelector is null
      const typePillsHtml = SEARCH_TYPES.map(t => {
        const isSelected = this.selectedType === t.id;
        return `<button type="button" class="type-pill-btn ${isSelected ? 'active' : ''}" data-type="${t.id}">${escapeHtml(t.label)}</button>`;
      }).join('');
      const genrePillsHtml = CANONICAL_GENRES.map(g => {
        const isSelected = this.selectedGenres.has(g);
        return `<button type="button" class="genre-pill-btn ${isSelected ? 'active' : ''}" data-genre="${escapeHtml(g)}">${escapeHtml(g)}</button>`;
      }).join('');
      this.container.innerHTML = `
        <div class="search-header">
          <h2 class="section-title">Search Catalog</h2>
          <div class="search-input-group">
            <input
              type="text"
              id="catalog-search-input"
              class="input-control"
              placeholder="Search by title, Romaji, English, character, acronym..."
              value="${escapeHtml(this.currentQuery)}"
              aria-label="Search catalog"
            />
          </div>
          <div class="type-filter-bar">${typePillsHtml}</div>
          <div class="genre-filter-header">
            <span>Filter by Genre (${this.selectedGenres.size} selected):</span>
          </div>
          <div class="genre-pill-bar">${genrePillsHtml}</div>
        </div>
        <div class="search-results-meta"><span>Found <strong>${results.length}</strong> catalog anime</span></div>
        <div class="search-results-list" id="search-results-area">
          ${cardsHtml}
        </div>
      `;
    }
  }
  attachCardActionListeners(resultsArea) {
    // 0. External Provider Links (AniList / MyAnimeList)
    resultsArea.querySelectorAll?.('.provider-link-btn')?.forEach(linkBtn => {
      linkBtn.addEventListener?.('click', e => {
        e.stopPropagation();
        const url = linkBtn.getAttribute('href');
        if (url) {
          if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
            e.preventDefault();
            chrome.tabs.create({
              url
            });
          }
        }
      });
    });

    // 1. Bookmark Toggle Button
    resultsArea.querySelectorAll?.('.bookmark-search-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        try {
          const res = await this.libraryService.toggleBookmark(id);
          if (res.bookmarked) {
            btn.classList?.remove('btn-primary');
            btn.classList?.add('btn-secondary');
            btn.textContent = '🔖 Bookmarked';
            showToast('Bookmarked anime! Saved to My Anime.');
          } else {
            btn.classList?.remove('btn-secondary');
            btn.classList?.add('btn-primary');
            btn.textContent = '🔖 Bookmark';
            showToast('Removed from bookmarks.');
          }
          this.onStateChange?.();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // 2. Toggle Seasons Expansion
    resultsArea.querySelectorAll?.('.toggle-seasons-btn')?.forEach(btn => {
      btn.addEventListener?.('click', () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        if (this.expandedAnimeIds.has(id)) {
          this.expandedAnimeIds.delete(id);
        } else {
          this.expandedAnimeIds.add(id);
        }
        this.performSearchAndUpdateResults();
      });
    });

    // 3. Season Complete Button
    resultsArea.querySelectorAll?.('.season-complete-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        const seasonNum = parseInt(btn.getAttribute('data-season') || '1', 10);
        if (!id) return;
        try {
          await this.libraryService.markComplete(id, undefined, seasonNum);
          showToast(`Marked Season ${seasonNum} Completed!`);
          this.onStateChange?.();
          await this.performSearchAndUpdateResults();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // 4. Season Plan Button
    resultsArea.querySelectorAll?.('.season-plan-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        const seasonNum = parseInt(btn.getAttribute('data-season') || '1', 10);
        if (!id) return;
        try {
          await this.libraryService.updateWatchStatus(id, 'PLANNED', seasonNum);
          showToast(`Added Season ${seasonNum} to Planned!`);
          this.onStateChange?.();
          await this.performSearchAndUpdateResults();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // 5. Season Caught Up Button
    resultsArea.querySelectorAll?.('.season-caught-up-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        const seasonNum = parseInt(btn.getAttribute('data-season') || '1', 10);
        if (!id) return;
        try {
          await this.libraryService.updateWatchStatus(id, 'CAUGHT_UP', seasonNum);
          showToast(`Marked Season ${seasonNum} as Caught Up!`);
          this.onStateChange?.();
          await this.performSearchAndUpdateResults();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // 6. Copy Title Button
    resultsArea.querySelectorAll?.('.copy-search-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        try {
          const copied = await this.libraryService.copyTitle(id);
          showToast(`Copied "${copied}"!`);
        } catch {
          showToast('Unable to copy title', 2500, true);
        }
      });
    });

    // 7. Complete whole anime
    resultsArea.querySelectorAll?.('.complete-search-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        btn.setAttribute?.('disabled', 'true');
        btn.textContent = 'Saving...';
        try {
          await this.libraryService.markComplete(id);
          showToast('Marked as Completed! Added to library.');
          this.onStateChange?.();
          await this.performSearchAndUpdateResults();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
          btn.removeAttribute?.('disabled');
        }
      });
    });

    // 8. Emoji Rating
    resultsArea.querySelectorAll?.('.emoji-btn')?.forEach(emojiBtn => {
      emojiBtn.addEventListener?.('click', async () => {
        const val = parseInt(emojiBtn.getAttribute('data-val') || '0', 10);
        const parent = emojiBtn.closest?.('.emoji-rating');
        const animeId = parent?.getAttribute('data-anime-id');
        if (!animeId || val <= 0) return;
        const opt = EMOJI_RATING_OPTIONS.find(o => o.val === val);
        const label = opt ? `${opt.char} ${opt.shortName}` : `${val}/5`;
        try {
          await this.libraryService.rateAnime(animeId, val);
          showToast(`Rated: ${label}!`);
          parent.querySelectorAll?.('.emoji-btn')?.forEach(b => {
            b.classList?.toggle('selected', b === emojiBtn);
          });
          this.onStateChange?.();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });
  }
}