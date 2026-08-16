import { showToast, showConfirmModal, formatDate, escapeHtml, renderEmojiRatingHtml, EMOJI_RATING_OPTIONS, renderProviderLinksHtml } from './ui-helpers.js';
export class MyAnimeView {
  currentSearchQuery = '';
  currentGenreFilter = '';
  currentTypeFilter = '';
  currentStatusTab = 'COMPLETED';
  constructor(container, libraryService, onStateChange) {
    this.container = container;
    this.libraryService = libraryService;
    this.onStateChange = onStateChange;
  }
  async render() {
    const items = await this.libraryService.getCompletedLibrary(this.currentSearchQuery, this.currentGenreFilter, this.currentStatusTab, this.currentTypeFilter);
    this.renderLibrary(items);
  }
  renderLibrary(items) {
    const statusTabLabels = [{
      id: 'ALL',
      label: 'All'
    }, {
      id: 'BOOKMARKED',
      label: '🔖 Bookmarked'
    }, {
      id: 'WATCHING',
      label: '▶ Watching'
    }, {
      id: 'COMPLETED',
      label: '✓ Completed'
    }, {
      id: 'PLANNED',
      label: '📋 Planned'
    }, {
      id: 'CAUGHT_UP',
      label: '✓ Caught Up'
    }];
    const statusTabsHtml = statusTabLabels.map(tab => {
      const isSelected = this.currentStatusTab === tab.id;
      return `<button type="button" class="status-tab-btn ${isSelected ? 'active' : ''}" data-status="${tab.id}">${tab.label}</button>`;
    }).join('');
    const countLabel = `${items.length} ${this.currentStatusTab.toLowerCase()}`;
    const headerHtml = `
      <div class="library-header">
        <h2 class="section-title">My Anime Library</h2>
        <span class="library-count">${countLabel}</span>
      </div>

      <div class="library-status-tabs">
        ${statusTabsHtml}
      </div>

      <div class="library-controls">
        <input
          type="text"
          id="library-search-input"
          class="input-control input-sm"
          placeholder="Filter personal collection..."
          value="${escapeHtml(this.currentSearchQuery)}"
          aria-label="Filter personal collection"
        />
        <select id="library-type-filter" class="select-control select-sm" aria-label="Filter by type">
          <option value="">All Types</option>
          <option value="TV" ${this.currentTypeFilter === 'TV' ? 'selected' : ''}>TV</option>
          <option value="MOVIE" ${this.currentTypeFilter === 'MOVIE' ? 'selected' : ''}>Movie</option>
          <option value="OVA" ${this.currentTypeFilter === 'OVA' ? 'selected' : ''}>OVA</option>
          <option value="ONA" ${this.currentTypeFilter === 'ONA' ? 'selected' : ''}>ONA</option>
          <option value="SPECIAL" ${this.currentTypeFilter === 'SPECIAL' ? 'selected' : ''}>Special</option>
        </select>
        <select id="library-genre-filter" class="select-control select-sm" aria-label="Filter by genre">
          <option value="">All Genres</option>
          <option value="Action" ${this.currentGenreFilter === 'Action' ? 'selected' : ''}>Action</option>
          <option value="Adventure" ${this.currentGenreFilter === 'Adventure' ? 'selected' : ''}>Adventure</option>
          <option value="Comedy" ${this.currentGenreFilter === 'Comedy' ? 'selected' : ''}>Comedy</option>
          <option value="Drama" ${this.currentGenreFilter === 'Drama' ? 'selected' : ''}>Drama</option>
          <option value="Fantasy" ${this.currentGenreFilter === 'Fantasy' ? 'selected' : ''}>Fantasy</option>
          <option value="Mystery" ${this.currentGenreFilter === 'Mystery' ? 'selected' : ''}>Mystery</option>
          <option value="Psychological" ${this.currentGenreFilter === 'Psychological' ? 'selected' : ''}>Psychological</option>
          <option value="Romance" ${this.currentGenreFilter === 'Romance' ? 'selected' : ''}>Romance</option>
          <option value="Sci-Fi" ${this.currentGenreFilter === 'Sci-Fi' ? 'selected' : ''}>Sci-Fi</option>
          <option value="Slice of Life" ${this.currentGenreFilter === 'Slice of Life' ? 'selected' : ''}>Slice of Life</option>
          <option value="Sports" ${this.currentGenreFilter === 'Sports' ? 'selected' : ''}>Sports</option>
          <option value="Supernatural" ${this.currentGenreFilter === 'Supernatural' ? 'selected' : ''}>Supernatural</option>
        </select>
      </div>
    `;
    if (items.length === 0) {
      this.container.innerHTML = `
        ${headerHtml}
        <div class="empty-state">
          <span class="empty-icon">📖</span>
          <h3>No Anime in ${this.currentStatusTab}</h3>
          <p>Bookmark anime from Search to track them, or mark recommendations as Watching or Completed.</p>
        </div>
      `;
      this.attachFilterListeners();
      return;
    }
    const cardsHtml = items.map(item => {
      const anime = item.anime;
      const state = item.state;
      const isBookmarked = state.bookmarked === true;
      const notificationsOn = state.notificationEnabled === true;
      const genresHtml = anime.genres.slice(0, 3).map(g => `<span class="tag tag-genre">${escapeHtml(g)}</span>`).join('');

      // Release & User Status Badges
      const releaseBadgeText = anime.releaseStatus === 'ONGOING' ? '🟢 Ongoing' : anime.releaseStatus === 'UPCOMING' ? '🟡 Upcoming' : '🔵 Completed';
      let badgesHtml = `<span class="badge badge-release">${releaseBadgeText}</span>`;
      if (isBookmarked) {
        badgesHtml += `<span class="badge badge-bookmarked">🔖 Bookmarked</span>`;
      }
      if (state.status === 'COMPLETED') {
        badgesHtml += `<span class="badge badge-completed">✓ Completed</span>`;
      } else if (state.status === 'WATCHING') {
        badgesHtml += `<span class="badge badge-watching">▶ Watching</span>`;
      } else if (state.status === 'PLANNED') {
        badgesHtml += `<span class="badge badge-planned">📋 Planned</span>`;
      } else if (state.status === 'CAUGHT_UP') {
        badgesHtml += `<span class="badge badge-caught-up">✓ Caught Up</span>`;
      }
      const dateText = state.completedAt ? `Completed ${formatDate(state.completedAt)}` : `Updated ${formatDate(state.updatedAt)}`;
      const providerLinksHtml = renderProviderLinksHtml(anime);
      return `
          <div class="library-item-card" data-anime-id="${escapeHtml(anime.id)}">
            <div class="library-card-main">
              <div class="library-title-row">
                <div class="title-with-status">
                  <h3 class="anime-title">${escapeHtml(anime.title)}</h3>
                  <div class="status-badges-group">
                    ${badgesHtml}
                  </div>
                </div>
                <span class="completion-date">${dateText}</span>
              </div>
              <div class="anime-meta">
                <span>${escapeHtml(anime.format || anime.type || 'TV')}</span>
                <span>•</span>
                <span>${anime.episodes} Ep</span>
                <span>•</span>
                <span>★ ${anime.scores?.globalScore?.toFixed(1) || '8.0'}</span>
              </div>
              <div class="rec-tags">
                ${genresHtml}
              </div>
              ${providerLinksHtml}
            </div>

            <!-- Per-item Watch Status & Notification Bar -->
            <div class="library-item-bar">
              <div class="status-select-wrapper">
                <label class="status-select-label">Status:</label>
                <select class="select-control select-xs item-status-select" data-anime-id="${escapeHtml(anime.id)}">
                  <option value="NONE" ${state.status === 'NONE' ? 'selected' : ''}>None</option>
                  <option value="WATCHING" ${state.status === 'WATCHING' ? 'selected' : ''}>▶ Watching</option>
                  <option value="COMPLETED" ${state.status === 'COMPLETED' ? 'selected' : ''}>✓ Completed</option>
                  <option value="PLANNED" ${state.status === 'PLANNED' ? 'selected' : ''}>📋 Planned</option>
                  <option value="CAUGHT_UP" ${state.status === 'CAUGHT_UP' ? 'selected' : ''}>✓ Caught Up</option>
                  <option value="DROPPED" ${state.status === 'DROPPED' ? 'selected' : ''}>Dropped</option>
                  <option value="ON_HOLD" ${state.status === 'ON_HOLD' ? 'selected' : ''}>On Hold</option>
                </select>
              </div>

              ${isBookmarked ? `
                <button type="button" class="btn ${notificationsOn ? 'btn-primary' : 'btn-secondary'} btn-xs notify-toggle-btn" data-anime-id="${escapeHtml(anime.id)}" title="Toggle update notifications for new episodes/seasons">
                  ${notificationsOn ? '🔔 Updates: ON' : '🔕 Updates: OFF'}
                </button>
              ` : ''}
            </div>

            <div class="library-card-footer">
              <div class="rating-wrapper">
                <span class="rating-label">My Rating:</span>
                ${renderEmojiRatingHtml(state.userRating, anime.id)}
              </div>
              <div class="action-btn-group">
                <button class="btn ${isBookmarked ? 'btn-secondary' : 'btn-primary'} btn-xs bookmark-lib-btn" data-anime-id="${escapeHtml(anime.id)}" title="Bookmark toggle">
                  ${isBookmarked ? '🔖 Bookmarked' : '🔖 Bookmark'}
                </button>
                <button class="btn btn-secondary btn-xs copy-lib-btn" data-anime-id="${escapeHtml(anime.id)}" title="Copy Title">
                  📋 Copy
                </button>
                <button class="btn btn-outline-danger btn-xs remove-lib-btn" data-anime-id="${escapeHtml(anime.id)}" title="Remove from Collection">
                  ✕ Remove
                </button>
              </div>
            </div>
          </div>
        `;
    }).join('');
    this.container.innerHTML = `
      ${headerHtml}
      <div class="library-list">
        ${cardsHtml}
      </div>
    `;
    this.attachFilterListeners();
    this.attachItemListeners();
  }
  attachFilterListeners() {
    const searchInput = this.container.querySelector?.('#library-search-input');
    const genreSelect = this.container.querySelector?.('#library-genre-filter');
    const typeSelect = this.container.querySelector?.('#library-type-filter');
    if (searchInput && searchInput.addEventListener) {
      let debounceTimer;
      searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          this.currentSearchQuery = searchInput.value;
          this.render();
        }, 180);
      });
    }
    if (genreSelect && genreSelect.addEventListener) {
      genreSelect.addEventListener('change', () => {
        this.currentGenreFilter = genreSelect.value;
        this.render();
      });
    }
    if (typeSelect && typeSelect.addEventListener) {
      typeSelect.addEventListener('change', () => {
        this.currentTypeFilter = typeSelect.value;
        this.render();
      });
    }

    // Status tabs
    this.container.querySelectorAll?.('.status-tab-btn')?.forEach(btn => {
      btn.addEventListener?.('click', () => {
        const st = btn.getAttribute('data-status');
        if (st) {
          this.currentStatusTab = st;
          this.render();
        }
      });
    });
  }
  attachItemListeners() {
    // External Provider Links (AniList / MyAnimeList)
    this.container.querySelectorAll?.('.provider-link-btn')?.forEach(linkBtn => {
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

    // Status Select dropdown
    this.container.querySelectorAll?.('.item-status-select')?.forEach(sel => {
      sel.addEventListener?.('change', async () => {
        const id = sel.getAttribute('data-anime-id');
        const newStatus = sel.value;
        if (!id) return;
        try {
          if (newStatus === 'COMPLETED') {
            await this.libraryService.markComplete(id);
            showToast('Marked as Completed!');
          } else {
            await this.libraryService.updateWatchStatus(id, newStatus);
            showToast(`Updated status to: ${newStatus}!`);
          }
          this.onStateChange?.();
          await this.render();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // Notify Toggle button
    this.container.querySelectorAll?.('.notify-toggle-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        const state = await this.libraryService.toggleBookmark(id, true);
        const currentNotify = state.state.notificationEnabled === true;
        const newNotify = !currentNotify;
        try {
          await this.libraryService.setBookmarkNotification(id, newNotify);
          showToast(newNotify ? '🔔 Update tracking enabled for this anime!' : '🔕 Update tracking turned off.');
          this.onStateChange?.();
          await this.render();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // Bookmark Toggle button
    this.container.querySelectorAll?.('.bookmark-lib-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        try {
          const res = await this.libraryService.toggleBookmark(id);
          showToast(res.bookmarked ? 'Bookmarked anime!' : 'Removed from bookmarks.');
          this.onStateChange?.();
          await this.render();
        } catch (err) {
          showToast(`Error: ${String(err)}`, 2500, true);
        }
      });
    });

    // Copy Title
    this.container.querySelectorAll?.('.copy-lib-btn')?.forEach(btn => {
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

    // Remove from Library
    this.container.querySelectorAll?.('.remove-lib-btn')?.forEach(btn => {
      btn.addEventListener?.('click', async () => {
        const id = btn.getAttribute('data-anime-id');
        if (!id) return;
        showConfirmModal('Remove from Collection?', 'This will remove this anime from your collection and return it to your candidate pool.', async () => {
          try {
            await this.libraryService.removeFromCompleted(id);
            await this.libraryService.toggleBookmark(id, false);
            showToast('Removed from Collection.');
            this.onStateChange?.();
            await this.render();
          } catch (err) {
            showToast(`Error: ${String(err)}`, 2500, true);
          }
        }, 'Remove Anime', true);
      });
    });

    // Emoji Rating
    this.container.querySelectorAll?.('.emoji-btn')?.forEach(emojiBtn => {
      emojiBtn.addEventListener?.('click', async () => {
        const val = parseInt(emojiBtn.getAttribute('data-val') || '0', 10);
        const parent = emojiBtn.closest?.('.emoji-rating');
        const animeId = parent?.getAttribute('data-anime-id');
        if (!animeId || val <= 0) return;
        const opt = EMOJI_RATING_OPTIONS.find(o => o.val === val);
        const label = opt ? `${opt.char} ${opt.shortName}` : `${val}/5`;
        try {
          await this.libraryService.rateAnime(animeId, val);
          showToast(`Updated rating to: ${label}!`);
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