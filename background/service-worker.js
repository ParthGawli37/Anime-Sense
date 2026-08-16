import { SCHEMA_VERSION, STORAGE_KEYS, NOTIFICATION_CONFIG } from '../config/constants.js';
import { DEFAULT_USER_SETTINGS } from '../models/settings.js';
import { StaticMetadataProvider, AniListProvider, ProviderManager } from '../metadata/index.js';
import { StorageService } from '../storage/storage-service.js';
import { ChromeLocalStorageEngine } from '../storage/chrome-local-storage.js';
console.log('[AnimeSense] Service Worker Initializing...');

// Initialize storage and provider subsystem
const storageEngine = new ChromeLocalStorageEngine();
const storageService = new StorageService(storageEngine);
const staticProvider = new StaticMetadataProvider();
const aniListProvider = new AniListProvider();
const providerManager = new ProviderManager(staticProvider, aniListProvider, storageService);

/**
 * Checks for updates on bookmarked anime that have update notifications enabled.
 * Compares latest metadata from provider against recorded user state:
 * - New episode releases
 * - Upcoming -> Airing / Ongoing status transitions
 * - New season announcements / releases
 * Deduplicates notifications using persistent state.
 */
export async function checkBookmarkedAnimeUpdates() {
  const settings = await storageService.getSettings();
  if (!settings.notificationsEnabled) {
    console.log('[AnimeSense Background] Notifications disabled globally in settings.');
    return {
      checkedCount: 0,
      notifiedCount: 0,
      updatesDetected: []
    };
  }
  const allStates = await storageService.getUserAnimeStates();
  const bookmarkedStates = Object.values(allStates).filter(s => s.bookmarked === true && s.notificationEnabled === true);
  if (bookmarkedStates.length === 0) {
    console.log('[AnimeSense Background] No bookmarked anime with update tracking enabled.');
    return {
      checkedCount: 0,
      notifiedCount: 0,
      updatesDetected: []
    };
  }
  const notificationHistory = await storageService.getNotificationHistory();
  const now = Date.now();
  const updatesDetected = [];
  let notifiedCount = 0;
  for (const state of bookmarkedStates) {
    try {
      const anime = await providerManager.getAnimeById(state.animeId);
      if (!anime) continue;
      const latestEpisodes = anime.episodes || 0;
      const latestStatus = anime.releaseStatus || anime.status || 'COMPLETED';
      const latestSeasonCount = anime.seasons ? anime.seasons.length : 1;
      const prevEpisodes = state.lastKnownEpisodes !== undefined ? state.lastKnownEpisodes : latestEpisodes;
      const prevStatus = state.lastKnownStatus !== undefined ? state.lastKnownStatus : latestStatus;
      const prevSeasonCount = state.lastKnownSeasonCount !== undefined ? state.lastKnownSeasonCount : latestSeasonCount;
      let changeDetected = false;
      let notificationTitle = '';
      let notificationMessage = '';
      let updateType = '';

      // 1. Check for New Episode Released
      if (latestEpisodes > prevEpisodes && prevEpisodes > 0) {
        updateType = 'NEW_EPISODE';
        notificationTitle = `New Episode: ${anime.title}`;
        notificationMessage = `Episode ${latestEpisodes} is now available to watch!`;
        changeDetected = true;
      }
      // 2. Check for Upcoming -> Releasing / Ongoing Transition
      else if (prevStatus === 'UPCOMING' && (latestStatus === 'ONGOING' || latestStatus === 'COMPLETED')) {
        updateType = 'STATUS_CHANGE';
        notificationTitle = `Now Airing: ${anime.title}`;
        notificationMessage = `${anime.title} has started airing!`;
        changeDetected = true;
      }
      // 3. Check for New Season Announced / Released
      else if (latestSeasonCount > prevSeasonCount && prevSeasonCount > 0) {
        updateType = 'NEW_SEASON';
        notificationTitle = `New Season: ${anime.title}`;
        notificationMessage = `Season ${latestSeasonCount} has been added!`;
        changeDetected = true;
      }
      if (changeDetected) {
        const dedupeKey = `${state.animeId}_${updateType}_${latestEpisodes}_${latestStatus}_${latestSeasonCount}`;

        // Prevent repeat notifications for the same event
        if (!notificationHistory[dedupeKey]) {
          notificationHistory[dedupeKey] = {
            timestamp: now,
            animeId: state.animeId,
            type: updateType,
            title: notificationTitle,
            message: notificationMessage
          };
          updatesDetected.push({
            animeId: state.animeId,
            type: updateType,
            title: notificationTitle,
            detail: notificationMessage
          });

          // Trigger browser notification if available
          if (typeof chrome !== 'undefined' && chrome.notifications && chrome.notifications.create) {
            try {
              chrome.notifications.create(`animesense_${Date.now()}_${state.animeId}`, {
                type: 'basic',
                iconUrl: 'assets/icon-128.png',
                title: notificationTitle,
                message: notificationMessage,
                priority: 1
              });
            } catch (notifyErr) {
              console.warn('[AnimeSense Background] chrome.notifications.create failed:', notifyErr);
            }
          }
          notifiedCount++;
        }

        // Update state with newly observed values
        state.lastKnownEpisodes = latestEpisodes;
        state.lastKnownStatus = latestStatus;
        state.lastKnownSeasonCount = latestSeasonCount;
        state.updatedAt = now;
        await storageService.saveUserAnimeState(state);
      }
    } catch (animeErr) {
      console.warn(`[AnimeSense Background] Error checking update for ${state.animeId}:`, animeErr);
    }
  }
  await storageService.saveNotificationHistory(notificationHistory);
  console.log(`[AnimeSense Background] Checked ${bookmarkedStates.length} bookmarks. Updates sent: ${notifiedCount}`);
  return {
    checkedCount: bookmarkedStates.length,
    notifiedCount,
    updatesDetected
  };
}

// Service worker lifecycle & alarm listeners
if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onInstalled.addListener(details => {
    console.log(`[AnimeSense] Extension installed/updated: ${details.reason}`);
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.get([STORAGE_KEYS.SCHEMA_VERSION], result => {
        if (!result[STORAGE_KEYS.SCHEMA_VERSION]) {
          chrome.storage.local.set({
            [STORAGE_KEYS.SCHEMA_VERSION]: SCHEMA_VERSION,
            [STORAGE_KEYS.USER_SETTINGS]: DEFAULT_USER_SETTINGS,
            [STORAGE_KEYS.USER_ANIME_STATES]: {},
            [STORAGE_KEYS.INTERACTION_EVENTS]: [],
            [STORAGE_KEYS.CUSTOM_ANIME_METADATA]: {},
            [STORAGE_KEYS.NOTIFICATION_HISTORY]: {}
          }, () => {
            console.log('[AnimeSense] Initialized fresh local storage for v1.0.4.');
          });
        }
      });
    }

    // Schedule background periodic update check alarm (12 hours)
    if (chrome.alarms && chrome.alarms.create) {
      chrome.alarms.create(NOTIFICATION_CONFIG.ALARM_NAME, {
        periodInMinutes: NOTIFICATION_CONFIG.DEFAULT_PERIOD_MINUTES
      });
      console.log(`[AnimeSense Background] Registered alarm: ${NOTIFICATION_CONFIG.ALARM_NAME}`);
    }
  });

  // Alarm listener for scheduled checks
  if (chrome.alarms && chrome.alarms.onAlarm) {
    chrome.alarms.onAlarm.addListener(alarm => {
      if (alarm.name === NOTIFICATION_CONFIG.ALARM_NAME) {
        console.log('[AnimeSense Background] Scheduled alarm triggered, checking updates...');
        checkBookmarkedAnimeUpdates().catch(err => {
          console.error('[AnimeSense Background] Update check error:', err);
        });
      }
    });
  }

  // Listen for messages from popup, test fixtures, or manual refresh
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'PING') {
      sendResponse({
        status: 'PONG',
        timestamp: Date.now()
      });
      return true;
    }
    if (message?.type === 'CHECK_UPDATES_NOW') {
      checkBookmarkedAnimeUpdates().then(res => sendResponse({
        success: true,
        ...res
      })).catch(err => sendResponse({
        success: false,
        error: String(err)
      }));
      return true; // Keep channel open for async response
    }

    return false;
  });
}