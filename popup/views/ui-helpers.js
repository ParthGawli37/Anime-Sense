export function showToast(message, duration = 2500, isError = false) {
  if (typeof document === 'undefined') return;
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  toast.classList.toggle('error', isError);
  setTimeout(() => {
    toast.classList.add('hidden');
  }, duration);
}
export function formatDate(timestamp) {
  if (!timestamp) return 'Recently';
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}
export function showConfirmModal(title, message, onConfirm, confirmButtonText = 'Confirm', isDestructive = true) {
  if (typeof document === 'undefined') {
    onConfirm();
    return;
  }
  const modalContainer = document.getElementById('modal-container');
  if (!modalContainer) {
    if (typeof confirm !== 'undefined' ? confirm(message) : true) {
      onConfirm();
    }
    return;
  }
  modalContainer.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h3 id="modal-title" class="modal-title">${escapeHtml(title)}</h3>
        <p class="modal-message">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button id="modal-cancel-btn" class="btn btn-secondary">Cancel</button>
          <button id="modal-confirm-btn" class="btn ${isDestructive ? 'btn-danger' : 'btn-primary'}">
            ${escapeHtml(confirmButtonText)}
          </button>
        </div>
      </div>
    </div>
  `;
  modalContainer.classList.remove('hidden');
  const cancelBtn = document.getElementById('modal-cancel-btn');
  const confirmBtn = document.getElementById('modal-confirm-btn');
  const backdrop = document.getElementById('modal-backdrop');
  const closeModal = () => {
    modalContainer.classList.add('hidden');
    modalContainer.innerHTML = '';
  };
  cancelBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', e => {
    if (e.target === backdrop) closeModal();
  });
  confirmBtn?.addEventListener('click', async () => {
    confirmBtn.setAttribute('disabled', 'true');
    confirmBtn.textContent = 'Processing...';
    try {
      await onConfirm();
    } finally {
      closeModal();
    }
  });
}
export function escapeHtml(text) {
  if (text === undefined || text === null) return '';
  const str = String(text);
  if (typeof document !== 'undefined') {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
export const EMOJI_RATING_OPTIONS = [{
  val: 1,
  char: '😡',
  label: 'Terrible (1/5)',
  shortName: 'Terrible'
}, {
  val: 2,
  char: '🙁',
  label: 'Poor (2/5)',
  shortName: 'Poor'
}, {
  val: 3,
  char: '😐',
  label: 'Average (3/5)',
  shortName: 'Average'
}, {
  val: 4,
  char: '🙂',
  label: 'Good (4/5)',
  shortName: 'Good'
}, {
  val: 5,
  char: '🤩',
  label: 'Masterpiece (5/5)',
  shortName: 'Masterpiece'
}];
export function renderEmojiRatingHtml(rating, animeId = '') {
  const current = rating || 0;
  const normalized = current > 5 ? Math.round(current / 2) : current;
  let html = `<div class="emoji-rating" data-anime-id="${escapeHtml(animeId)}" role="group" aria-label="Rate this anime">`;
  for (const opt of EMOJI_RATING_OPTIONS) {
    const isSelected = opt.val === normalized;
    html += `<button type="button" class="emoji-btn ${isSelected ? 'selected' : ''}" data-val="${opt.val}" title="${opt.label}" aria-label="${opt.label}">${opt.char}</button>`;
  }
  html += `</div>`;
  return html;
}
export const renderStarRatingHtml = renderEmojiRatingHtml;
/**
 * Builds direct external provider URLs for AniList and MyAnimeList.
 * Does NOT guess IDs, search Google, or construct title slugs.
 */
export function buildProviderLinks(anime) {
  const links = [];

  // Extract AniList ID
  const anilistId = anime.anilistId !== undefined && anime.anilistId !== null && anime.anilistId !== '' ? anime.anilistId : anime.providerIds?.anilist;
  if (anilistId !== undefined && anilistId !== null && anilistId !== '') {
    const cleanId = typeof anilistId === 'string' && anilistId.startsWith('anilist-') ? anilistId.replace('anilist-', '') : anilistId;
    if (/^\d+$/.test(String(cleanId))) {
      links.push({
        provider: 'AniList',
        name: 'AniList',
        url: `https://anilist.co/anime/${cleanId}`,
        className: 'anilist-link-btn'
      });
    }
  }

  // Extract MyAnimeList ID
  const malId = anime.malId !== undefined && anime.malId !== null && anime.malId !== '' ? anime.malId : anime.providerIds?.mal;
  if (malId !== undefined && malId !== null && malId !== '') {
    const cleanId = typeof malId === 'string' && malId.startsWith('mal-') ? malId.replace('mal-', '') : malId;
    if (/^\d+$/.test(String(cleanId))) {
      links.push({
        provider: 'MyAnimeList',
        name: 'MyAnimeList',
        url: `https://myanimelist.net/anime/${cleanId}`,
        className: 'mal-link-btn'
      });
    }
  }
  return links;
}

/**
 * Renders the compact secondary "More Info: [ AniList ↗ ] [ MyAnimeList ↗ ]" section.
 * Conditionally renders only available providers; returns empty string if neither exists.
 */
export function renderProviderLinksHtml(anime) {
  const links = buildProviderLinks(anime);
  if (links.length === 0) {
    return '';
  }
  const buttonsHtml = links.map(link => `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" class="provider-link-btn ${link.className}" data-provider="${link.provider}" title="View ${escapeHtml(anime.title)} on ${link.name}">` + `${link.name} ↗` + `</a>`).join(' ');
  return `
    <div class="more-info-row">
      <span class="more-info-label">More Info:</span>
      <div class="provider-links-group">
        ${buttonsHtml}
      </div>
    </div>
  `;
}