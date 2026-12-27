# AnimeSense 🎌

> **Privacy-first local anime recommendation browser extension that learns your taste from your interactions.**

**Version:** `1.0.4`  
**Architecture:** Google Chrome Extensions Manifest V3 (Vanilla JavaScript ES Modules)  
**Supported Browsers:** Opera, Google Chrome, Brave, Microsoft Edge, and all Chromium-based browsers  

---

## 1. What is AnimeSense?

**AnimeSense** is a lightweight, local-first personal anime recommendation and discovery extension for Opera and Chromium browsers. 

Most modern recommendation algorithms on streaming and social platforms trap users in generic popularity loops, require external cloud accounts, and collect personal viewing history. AnimeSense takes a fundamentally different approach:

- **Local-First:** Your taste profile, library and recommendations are worked out and kept in your browser with `chrome.storage.local`.
- **No Accounts / No Tracking:** No user accounts, no API keys and no analytics trackers. The one thing sent out is the text you type in an anime search, with any filters you chose, which goes to AniList to find more titles (see [Privacy](#8-privacy--local-storage-architecture)).
- **Interactive Multi-Dimensional Learning:** Learns your unique taste across 16 canonical genres, 61 narrative themes, and story traits based on how you rate, complete, search, and skip anime.
- **Maximal Marginal Relevance (MMR):** Mathematical diversity re-ranking ($\lambda = 0.75$) prevents monotonous genre clustering.
- **Persistent Snapshot Feeds:** Home recommendations stay stable until you explicitly choose to refresh.

---

## 2. Key Implemented Features

### 🌟 3-Step Taste Setup (Onboarding & Cold-Start Assist)
- **Step 1 / 3 (Canonical Taxonomy Discovery):** Searchable multi-select interface covering 81 canonical taxonomy entries (Genres, Themes, Demographics) with real-time live search and category filter pills (`[ All ] [ Genres ] [ Themes ] [ Demographics ]`).
- **Step 2 / 3 (Story & Narrative Priors):** 4 high-value preference questions configuring Protagonist Archetype (Strong/Overpowered, Strategic, Character Growth), Story Pacing (Fast, Balanced, Slow/Atmospheric), Narrative Tone (Dark/Gritty, Light/Heartwarming, Mixed), and Story Focus (World-Building, Characters, Action, Mystery).
- **Step 3 / 3 (Known Anime Calibration):** Optional catalog autocomplete search to rate anime you have previously watched on a 5-face scale.
- **Skip & Recalibrate:** Instant skip support for natural cold-start discovery, plus in-settings recalibration without losing your watch history.

### 🧠 Recommendation Engine & Machine Learning
- **Multi-Factor Scoring Engine:** Combines Genre affinity ($0.30$), Theme affinity ($0.25$), Story traits ($0.20$), Tag similarity ($0.05$), Item-to-item similarity ($0.10$), Global Quality ($0.06$), and Novelty ($0.04$), balanced with soft negative penalties ($0.35$).
- **Diversity Re-ranking (MMR):** Parameterized Maximal Marginal Relevance using Cosine distance and Jaccard set overlap to ensure variety in every feed.
- **Transparent Reasoning Explanations:** Every card displays transparent headline reasoning and structured bullet points explaining why it was recommended.
- **Hard Exclusions:** O(1) exclusion of completed titles, explicitly disliked anime, and unreleased upcoming content.

### 📌 Persistent Snapshot & Action Semantics
- **Persistent Snapshot Lifecycle:** Home recommendations are saved to storage with a unique `snapshotId` and restored byte-for-byte across popup close/reopen and browser restarts.
- **Header Refresh Control:** Clickable `✨ AnimeSense ↻` header button triggers a fresh snapshot on demand.
- **`[ ⏭️ Skip ]` Action:** Removes only the targeted anime from the active snapshot (shrinking the list by 1) without applying negative taste bias.
- **`[ ✓ Complete ]` Action:** Marks the anime as completed, updates the library, and removes only that anime from the active snapshot.
- **`[ 📋 Copy Title ]` Action:** Copies title in Canonical, English, or Romaji format without modifying the active snapshot.
- **5-Face Emoji Ratings:** Rating scale (`😞 1/5`, `😕 2/5`, `😐 3/5`, `🙂 4/5`, `🤩 5/5`) that updates taste weights without rearranging the active feed.

### 🔍 Catalog-Decoupled Search & Multi-Season Progress
- **Online Search with AniList:** Searches the bundled catalog and [AniList](https://anilist.co) together. Without internet, it searches the bundled catalog and the results still appear.
- **Type Filter:** TV, Movie, OVA, ONA and Special.
- **More Info Links:** Opens a title's AniList or MyAnimeList page in a new tab.
- **104-Title Bundled Catalog:** Local anime dataset with episode counts, global scores, genres, and rich story metadata.
- **Decoupled Search:** Search full catalog regardless of whether an anime is already in your Completed Library.
- **16-Genre Filter Bar:** Interactive multi-genre pill selection with OR discovery semantics and clear filters.
- **Multi-Season Lifecycle Tracking:** Expandable accordion displaying individual season titles, episode counts, release statuses (`🔵 Completed`, `🟢 Ongoing`, `🟡 Upcoming`), and season-specific watch actions (`[ ✓ Complete ]`, `[ ✓ Caught Up ]`, `[ ＋ Plan ]`).

### 🔖 Bookmarks & Update Notifications
- **Bookmarks:** Save any title from Search or My Anime. Bookmarking does not change your taste profile.
- **Watch Status:** Set Watching, Completed, Planned, Caught Up, Dropped or On Hold for each title.
- **Update Notifications (off by default):** Turn them on in Settings and for each bookmark. See [Current Limitations](#9-current-limitations) for what they can detect today.

### 📊 Taste Profile Dashboard & Settings
- **2x2 Metric Cards:** Live summary of Profile Confidence, Total Completed, Total Interactions, and Average Rating.
- **Visual Preference Bars:** Horizontal gradient bars for Top Positive Preferences (purple gradient) and Lower Preferences / Aversions (rose gradient).
- **Settings & Data Management:** Exploration rate tuning (5%, 10%, 20%), Copy title formatting, JSON Data Export & Import, Taste Profile Reset, History Clearing, and Complete Factory Reset.
- **Beta Evaluation Analytics:** In-popup analytics tracking recommendation conversion rates (Top-1, Top-3, Top-5 success) and JSON feedback export.

---

## 3. How the Recommendation System Works

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        AnimeSense Recommendation Architecture                          │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│   [ User Interaction ] ──> (Rating, Skip, Mark Complete, Copy, Search Select)          │
│            │                                                                           │
│            ▼                                                                           │
│   [ SignalProcessor ] ────> Calculates behavioral weight deltas                        │
│            │                (e.g. 5/5 -> +2.0, 1/5 -> -2.0, Complete -> +1.5)          │
│            ▼                                                                           │
│   [ FeatureExtractor ] ───> Extracts multi-hot vectors (Genres, Themes, Story Traits)  │
│            │                                                                           │
│            ▼                                                                           │
│   [ LearningEngine ] ─────> Updates accumulated scores & normalizes to [-1.0, +1.0]    │
│            │                                                                           │
│            ▼                                                                           │
│   [ UserTasteProfile ] ───> Persistent signed preference state                         │
│            │                                                                           │
│            ▼                                                                           │
│   [ CandidateGenerator ] ─> Applies hard exclusions (Completed, Disliked, Upcoming)    │
│            │                                                                           │
│            ▼                                                                           │
│   [ FeatureScorer ] ──────> Computes Cosine & Jaccard compatibility scores             │
│            │                                                                           │
│            ▼                                                                           │
│   [ DiversityReranker ] ──> Applies Maximal Marginal Relevance (MMR Lambda = 0.75)     │
│            │                                                                           │
│            ▼                                                                           │
│   [ ExplanationGenerator ]> Generates structured reasoning points & match percentage   │
│            │                                                                           │
│            ▼                                                                           │
│   [ RecommendationSnapshot]> Persists immutable snapshot array in chrome.storage.local  │
│            │                                                                           │
│            ▼                                                                           │
│   [ Home View UI ] ───────> Renders interactive recommendation cards                   │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Taste Learning & Interaction Signals

AnimeSense uses a signed linear-threshold learning model with continuous normalization:

$$\text{Normalized Weight} = \text{clamp}\left(\frac{\text{Raw Score}}{\max(\max|\text{Raw Score}|, 3.0)}, -1.0, 1.0\right)$$

### Behavioral Signal Weights (`config/constants.js`):
| Interaction Type | Weight Delta | Description |
| :--- | :---: | :--- |
| **`EXPLICIT_RATING (5/5 🤩)`** | $+2.0$ | Strong positive preference signal across all features |
| **`EXPLICIT_RATING (4/5 🙂)`** | $+1.0$ | Moderate positive preference signal |
| **`EXPLICIT_RATING (3/5 😐)`** | $0.0$ | Neutral signal (no taste weight mutation) |
| **`EXPLICIT_RATING (2/5 😕)`** | $-1.0$ | Moderate negative penalty |
| **`EXPLICIT_RATING (1/5 😞)`** | $-2.0$ | Strong negative penalty |
| **`MARK_COMPLETED`** | $+1.5$ | High-intent completion signal |
| **`REMOVE_COMPLETED`** | $-1.5$ | Neutral correction rollback (does not create negative dislike bias) |
| **`COPY_TITLE`** | $+0.4$ | High-interest external discovery intent |
| **`SEARCH_SELECT`** | $+0.3$ | Active exploration intent |
| **`WATCH_PROGRESS`** | $+0.5$ | Active engagement signal |
| **`DISMISS_RECOMMENDATION (Skip)`** | $0.0$ | Session-level suppression only (zero taste profile penalty) |

---

## 5. Installation Instructions

This project is a ready-to-run Manifest V3 browser extension with no build tools or package managers required.

### 🅰️ Installation in Opera
1. Open **Opera** and navigate to `opera://extensions` in the address bar.
2. Enable the **Developer Mode** toggle in the top-right corner.
3. Click the **Load unpacked** button in the top toolbar.
4. Select this project folder (the folder containing `manifest.json`).
5. AnimeSense is now installed. Pin the extension icon in your toolbar and click it to open.

### 🅱️ Installation in Google Chrome / Brave / Microsoft Edge
1. Open your browser and navigate to:
   - **Google Chrome:** `chrome://extensions`
   - **Brave Browser:** `brave://extensions`
   - **Microsoft Edge:** `edge://extensions`
2. Turn ON **Developer Mode** (top-right or left sidebar).
3. Click **Load unpacked**.
4. Select this project folder (the folder containing `manifest.json`).
5. The AnimeSense icon will appear in your extension toolbar.

---

## 6. How to Use AnimeSense

1. **First-Time Taste Setup:** When opened for the first time, complete the 3-step Taste Setup (or click *Skip Setup* if you prefer natural cold-start discovery).
2. **Explore Home:** Review personalized recommendation cards featuring transparent reasoning badges and match scores.
3. **Take Action on Recommendations:**
   - Click `[ 📋 Copy ]` to copy the canonical or English title to your clipboard.
   - Rate using the 5-face emojis (`😞` to `🤩`) to immediately refine your taste profile.
   - Click `[ ⏭️ Skip ]` to dismiss a title for this session without disliking its genres.
   - Click `[ ✓ Complete ]` to add the title to your Completed Library.
4. **Refresh Feed:** Click the `✨ AnimeSense ↻` header title anytime to generate a brand-new recommendation snapshot based on your evolved taste.
5. **Search & Multi-Season Exploration:** Switch to the **Search** tab to search the 104-title catalog and AniList, filter by type and 16 genres, bookmark titles, and expand multi-season franchise breakdowns.
6. **Track Your Library:** Switch to **My Anime** to manage your bookmarks and watch status (`Watching`, `Completed`, `Planned`, `Caught Up`).
7. **Inspect Your Taste:** Switch to **Taste** to view your real-time preference weights and confidence metrics.
8. **Settings & Recalibration:** Switch to **Settings** to recalibrate onboarding priors, adjust exploration ratios, or backup your data to JSON.

---

## 7. Project Structure

```text
Anime-Sense/
├── manifest.json            # Manifest V3 extension configuration
├── README.md                # Project documentation
├── assets/                  # Extension icons (16px, 48px, 128px)
│   ├── icon-16.png
│   ├── icon-48.png
│   └── icon-128.png
├── background/              # Extension background service worker
│   └── service-worker.js
├── config/                  # Configuration & taxonomy registries
│   ├── constants.js         # Signal weights, bounds, and thresholds
│   └── taxonomy.js          # 81-entry canonical taxonomy registry
├── data/                    # Local static metadata
│   ├── catalog.json         # Bundled offline 104-anime dataset
│   ├── catalog-data.js      # Catalog data module
│   └── index.js
├── evaluation/              # Beta evaluation & session funnel analytics
│   ├── evaluation-service.js
│   ├── failure-classifier.js
│   └── index.js
├── library/                 # Personal library & snapshot management
│   ├── library-service.js
│   └── index.js
├── metadata/                # Search & metadata lookup
│   ├── provider.interface.js
│   ├── provider-manager.js  # Combines the bundled catalog with AniList
│   ├── static-provider.js   # Bundled catalog
│   ├── anilist-provider.js  # Online search (AniList)
│   ├── mal-provider.js      # MyAnimeList through Jikan (not connected yet)
│   └── index.js
├── models/                  # Domain data schemas
│   ├── anime.js
│   ├── evaluation.js
│   ├── index.js
│   ├── interaction.js
│   ├── onboarding.js
│   ├── recommendation.js
│   ├── settings.js
│   ├── taste-profile.js
│   └── user-state.js
├── popup/                   # Popup user interface & views
│   ├── popup.html           # Main popup DOM structure
│   ├── popup.css            # Dark theme stylesheet
│   ├── popup.js             # Main router & controller
│   └── views/
│       ├── home-view.js     # Persistent recommendation snapshot view
│       ├── my-anime-view.js # Library & bookmarks view
│       ├── onboarding-view.js # 3-step Taste Setup flow
│       ├── search-view.js   # Catalog search & multi-season view
│       ├── settings-view.js # Settings, recalibration & backup view
│       ├── taste-view.js    # Taste profile visualization view
│       ├── ui-helpers.js    # DOM helpers, toasts, rating widgets
│       └── index.js
├── profile/                 # Machine learning & taste profile engine
│   ├── feature-extractor.js # Multi-dimensional feature extraction
│   ├── learning-engine.js   # Score updating, normalization & rebuilding
│   ├── signal-processor.js  # Behavioral signal calculations
│   ├── taste-profile-service.js # Profile persistence and lifecycle
│   └── index.js
├── recommendation/          # Recommendation scoring & MMR diversity
│   ├── baseline-recommender.js # Cold-start popularity baseline
│   ├── candidate-generator.js # Hard exclusion filtering
│   ├── diversity-reranker.js  # MMR diversity re-ranking algorithm
│   ├── explanation-generator.js # Transparent reasoning generator
│   ├── feature-scorer.js    # Cosine and Jaccard compatibility scoring
│   ├── novelty-scorer.js    # Inverse frequency novelty scoring
│   ├── quality-scorer.js    # Global score weighting
│   ├── recommendation-engine.js # Recommendation orchestration
│   ├── similarity.js        # Vector similarity math
│   └── index.js
├── storage/                 # Storage abstraction & Chrome storage engine
│   ├── chrome-local-storage.js # chrome.storage.local implementation
│   ├── memory-storage.js    # In-memory storage fallback
│   ├── storage-service.js   # Typed storage service layer
│   ├── storage.interface.js
│   └── index.js
└── utils/                   # Shared utilities
    ├── id-generator.js      # Unique ID generator
    ├── search-matcher.js    # Title and acronym matching
    ├── vector-math.js       # Vector math & clamping functions
    └── index.js
```

---

## 8. Privacy & Local Storage Architecture

- **Storage Location:** All user data (taste profile, library, interaction history, snapshots, settings) is stored locally in the browser via `chrome.storage.local`.
- **Storage Keys:**
  - `animesense_taste_profile`: Vector weights across genres, themes, and story traits.
  - `animesense_user_anime_states`: Watch statuses, progress, and individual ratings.
  - `animesense_interaction_events`: Chronological action log for profile rebuilding.
  - `animesense_recommendation_snapshot`: Persistent Home recommendations.
  - `animesense_user_settings`: Onboarding completion, exploration ratios, clipboard format.
  - `animesense_eval_feedback` / `animesense_eval_sessions`: Beta analytics.
  - `animesense_custom_anime_metadata`: Details of titles found through AniList.
  - `animesense_notification_history`: Update notifications already shown.
- **What Leaves Your Browser:** When you search for an anime, in the Search tab or in Taste Setup, the text you type and any filters go to AniList (`graphql.anilist.co`). AniList also sees your IP address, as any website does. Your ratings, library and taste profile are not sent.
- **No Telemetry:** No analytics trackers.
- **Permissions Requested:** `storage` (your data), `clipboardWrite` (copying titles), `notifications` and `alarms` (update checks every 12 hours).

---

## 9. Current Limitations

1. **Catalog Scope:** The bundled catalog contains 104 curated anime. Titles found through AniList have less detailed story data, so they are matched to your taste less precisely.
2. **Update Notifications:** The 12-hour check compares a bookmark with the copy saved in your browser and does not ask AniList for news. A change is noticed only after that title has come up again in an online search. Titles from the bundled catalog never change.
3. **Fixed Popup Interface:** The extension is designed for standard browser popup dimensions ($400 \times 580$).
4. **No Direct Video Streaming:** AnimeSense is a recommendation and taste intelligence engine; it does not host or scrape third-party video streams.

---

## 10. Development Status & License

- **Development Status:** `Personal Beta / Experimental` (v1.0.4).
- **License:** Open for personal development and testing.

# AnimeSense 🎌 — Beta Tester Guide

**Target Version:** `v1.0.4`  
**Target Environment:** Opera Desktop, Google Chrome, Brave Browser, Microsoft Edge  
**Build Architecture:** Manifest V3 (Local-First Extension)  

---

## 📌 Introduction for Testers

Thank you for testing **AnimeSense**! AnimeSense is a privacy-focused, client-side anime recommendation extension. It keeps your data in your browser, with no cloud accounts, no API keys, and no telemetry. Anime searches also go to AniList.

This guide provides structured test scenarios to verify core features, edge cases, and UI interactions.

---

## 🛠️ Step 1: Installation & Setup

1. **Get the Extension:** On this GitHub page, choose **Code > Download ZIP** and unzip it to a folder on your computer.
2. **Open Extensions Page:**
   - In **Opera:** Navigate to `opera://extensions`
   - In **Chrome / Brave / Edge:** Navigate to `chrome://extensions`
3. **Enable Developer Mode:** Turn ON the **Developer Mode** toggle (top-right corner).
4. **Load Extension:** Click **Load unpacked** and select the project folder containing `manifest.json`.
5. **Pin Icon:** Pin **AnimeSense** to your browser toolbar for quick access.

---

## 🧪 Test Scenarios & Verification Matrix

### Test Scenario 1: First-Launch Taste Setup (Onboarding)
- [ ] **Step 1 / 3 (Genres & Themes):**
  - Verify title: *"Let's learn your taste"*.
  - Use the search bar to type `"Isekai"` or `"Cyberpunk"` — verify pills filter instantly.
  - Click category pills (`[ All ] [ Genres ] [ Themes ] [ Demographics ]`) — verify list filters correctly.
  - Select 3–5 genres/themes (e.g., `Action`, `Fantasy`, `Adventure`). Selected items should glow purple with a checkmark (`✓ Action`).
  - Click **Next →**.
- [ ] **Step 2 / 3 (Story & Narrative Tone):**
  - Verify 4 narrative questions: *Protagonist Archetype*, *Story Pacing*, *Narrative Tone*, and *Story Focus Priority*.
  - Click your preferences (e.g. `⚡ Strong / Overpowered`, `⏩ Fast`, `🌑 Dark & Gritty`, `🗺️ World-Building`). Selected buttons should highlight purple.
  - Click **Next →**.
- [ ] **Step 3 / 3 (Known Anime Calibration):**
  - Type an anime you have watched (e.g., `"Solo Leveling"` or `"Re:ZERO"`) into the search bar.
  - Click the dropdown item to add it to your calibration list.
  - Click a face emoji (`😞` to `🤩`) to rate it.
  - Click **✨ Build My Recommendations**.
- [ ] **Expected Result:** Extension displays toast confirmation, transitions to the **Home** tab, and renders your first personalized recommendation feed.

---

### Test Scenario 2: Home Recommendation Snapshot & Action Semantics
- [ ] **Recommendation Cards:**
  - Verify card hierarchy: Title, Match % Badge (`XX% Match` or `Popular & Quality Discovery`), Release Status badge (`🔵 Completed` / `🟢 Ongoing` / `🟡 Upcoming`), Episode count, Score, Genres/Themes tags, and Explanation bullet points.
- [ ] **Copy Action:**
  - Click `[ 📋 Copy ]` on a card. Verify toast: `"Copied '<Title>'!"`.
  - Paste into address bar or notepad — verify the title matches.
  - Verify the recommendation cards do **NOT** reorder or regenerate.
- [ ] **5-Face Emoji Rating:**
  - Click `🤩` (5/5) or `🙂` (4/5) on a recommendation card.
  - Verify toast: `"Rated: 🤩 Excellent! Updated taste profile."`.
  - Verify the active recommendation feed remains stable and does **NOT** shift or reload.
- [ ] **Skip Action (`[ ⏭️ Skip ]`):**
  - Click `[ ⏭️ Skip ]` on the first recommendation card.
  - Verify toast: `"Skipped"`.
  - Verify **ONLY** that card disappears, the next card slides up to position #1, and the remaining list length decreases by 1 (no random cards injected).
- [ ] **Mark Complete (`[ ✓ Complete ]`):**
  - Click `[ ✓ Complete ]` on a recommendation.
  - Verify toast: `"Marked as Completed! Added to library."`.
  - Verify the item is removed from Home and added to **My Anime**.
- [ ] **Beta Feedback:**
  - Click `👍 Useful`, `👎 Not for me`, or `⏳ Maybe later` on a card.
  - Verify feedback highlights purple and toast confirms feedback saved.

---

### Test Scenario 3: Explicit Header Refresh (`✨ AnimeSense ↻`)
- [ ] **Header Refresh Interaction:**
  - After rating or completing anime in Test Scenario 2, click the **`✨ AnimeSense ↻`** header logo.
  - Verify toast: `"Recommendations refreshed"`.
  - Verify the feed regenerates 10 fresh recommendations reflecting your updated taste profile.
  - Verify completed anime are strictly excluded.

---

### Test Scenario 4: Search & Multi-Season Franchise Exploration
- [ ] **16-Genre Filter Bar:**
  - Switch to the **Search** tab.
  - Click `Fantasy` — verify catalog filters to fantasy titles.
  - Click `Action` as well — verify OR discovery semantics (shows anime with Fantasy OR Action).
  - Click `[ Clear Filters ]` — verify the full catalog is restored.
- [ ] **Type Filter:**
  - Click `Movie` — verify only movies appear, then click `All Types`.
- [ ] **Online Search:**
  - Search for a title that is not in the bundled catalog — verify AniList results appear.
  - Turn off your internet and search again — verify bundled titles are still found.
- [ ] **Bookmark:**
  - Bookmark a title — verify it appears under **My Anime → Bookmarked**.
- [ ] **Text Search:**
  - Search by canonical title (`"Attack on Titan"`), English title (`"Jobless Reincarnation"`), Romaji (`"Sousou no Frieren"`), or acronym (`"FMAB"`).
  - Verify matching results appear immediately.
- [ ] **Multi-Season Accordion Expansion:**
  - Find a multi-season show (e.g. *Attack on Titan*, *Re:ZERO*, *Demon Slayer*).
  - Click `"4 Seasons ▼"`.
  - Verify accordion expands to list Season 1, Season 2, Season 3, and Season 4 with individual episode counts, release statuses (`🔵 Completed` / `🟢 Ongoing` / `🟡 Upcoming`), and contextual action buttons (`[ ✓ Complete ]`, `[ ✓ Caught Up ]`, `[ ＋ Plan ]`).
  - Click `"4 Seasons ▲"` to collapse.

---

### Test Scenario 5: My Anime Library Management
- [ ] **Status Filtering Tabs:**
  - Switch to the **My Anime** tab.
  - Click through filter tabs: `All`, `Bookmarked`, `Watching`, `Completed`, `Planned`, `Caught Up`.
  - Verify only anime matching the selected status appear.
- [ ] **Search & Genre Filter in Library:**
  - Filter by genre or type in search box — verify personal library filters dynamically.
- [ ] **Rating Editor:**
  - Click face emojis on a card — verify rating updates instantly.
- [ ] **Safe Removal:**
  - Click `[ ✕ Remove ]` on an item.
  - Confirm the modal popup.
  - Verify item is removed from your collection and returned to candidate recommendation pool.

---

### Test Scenario 6: Taste Profile Visualization Dashboard
- [ ] **2x2 Metrics Grid:**
  - Switch to the **Taste** tab.
  - Verify 4 compact metric boxes: *Profile Confidence* (HIGH/MED/LOW), *Completed* count, *Interactions* count, and *Avg Rating*.
- [ ] **Horizontal Preference Bars:**
  - Verify **🔥 Top Positive Preferences** displays gradient purple bars with normalized values (e.g. `+1.00`, `+0.80`).
  - If you rated titles low (1/5 or 2/5), verify **💔 Lower Preferences & Aversions** displays rose gradient bars with negative values (e.g. `-0.42`).

---

### Test Scenario 7: Settings & Data Recalibration
- [ ] **Recalibrate Taste:**
  - Switch to **Settings**.
  - Click `[ 🎯 Recalibrate Taste Preferences ]`.
  - Verify Taste Setup opens in recalibration mode. Change preferences and click finish.
  - Verify updated priors are applied while your Completed Library remains preserved.
- [ ] **Data Export & Import:**
  - Click `[ 📥 Export My Data (JSON) ]` — verify `animesense_backup_YYYY-MM-DD.json` downloads.
  - Open JSON file in a text editor — verify valid JSON containing taste profile and library states.
- [ ] **Exploration Ratio & Title Format:**
  - Change exploration rate to 20% (Adventurous) and title format to Romaji.
  - Copy a title from Home — verify Romaji title is copied.
- [ ] **Factory Reset:**
  - Click `[ Delete All Data (Factory Reset) ]` and confirm.
  - Verify all data is wiped and the extension restarts at **Taste Setup Step 1 / 3**.

---

### Test Scenario 8: Stability & Persistence Edge Cases
- [ ] **Popup Close & Reopen:**
  - Open Home, copy a title, and click outside the extension to close the popup.
  - Reopen AnimeSense — verify the **exact same recommendation snapshot** is restored (no regeneration).
- [ ] **Browser Restart:**
  - Close Opera / Chrome completely and reopen.
  - Open AnimeSense — verify your snapshot, completed library, and taste profile are intact.

---

## 📝 Bug Reporting Template

If you encounter any unexpected behavior, please submit a report with the following details:

```text
Bug Report Format:
-------------------------------------------------------
1. Browser & Version: [e.g. Opera 112 / Chrome 127]
2. Extension Version: v1.0.4
3. Step to Reproduce: [e.g. Clicked Skip on Home recommendation #2]
4. Observed Behavior: [e.g. Recommendation list reloaded full set]
5. Expected Behavior: [e.g. Only item #2 should be removed, list shrinks to 9]
6. Console Errors (if any): Right-click popup -> Inspect -> Console tab
-------------------------------------------------------
```

