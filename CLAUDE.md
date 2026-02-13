# CLAUDE.md

## Project Overview

YouTube History Tracker is a Chrome extension (Manifest V3) that scrapes the YouTube history page, stores watched video metadata locally, and optionally forwards it to a local API endpoint. There is no build system, no bundler, and no external dependencies — the extension loads directly from source files as an unpacked Chrome extension.

## Repository Structure

```
youtube-history-extension/
├── manifest.json          # Chrome extension manifest (V3)
├── content.js             # Content script — scrapes YouTube history page
├── background.js          # Service worker — handles events, notifications, context menus
├── popup.html             # Extension popup UI template (inline CSS)
├── popup.js               # Popup logic — renders watch history and API status
├── generate_icons.html    # Utility page for generating extension icons via canvas
├── images/                # Extension icon assets (16, 48, 128px PNGs)
└── README.md
```

## Architecture

The extension has three main components that communicate via Chrome messaging APIs:

1. **Content Script (`content.js`)** — Runs on `youtube.com/feed/history`. Scrapes video elements from the DOM using YouTube-specific CSS selectors, stores results in `chrome.storage.local`, and sends data to an optional local API. Uses a MutationObserver for infinite scroll detection with 1-second debounce and 60-second periodic refresh.

2. **Service Worker (`background.js`)** — Handles extension lifecycle events (install, context menus), tracks API connection status, updates the badge count, and shows notifications.

3. **Popup UI (`popup.html` + `popup.js`)** — Displays the stored watch history list with clickable links, channel names, relative timestamps, and API connection status.

**Data flow:** Content script scrapes → stores in `chrome.storage.local` → popup reads from storage for display. Content script also optionally POSTs to a local API at `http://127.0.0.1:5000/api/youtube/history`.

## Technology Stack

- **Language:** Vanilla JavaScript (ES6+), HTML5, CSS3 (inline)
- **Platform:** Chrome Extensions API (Manifest V3)
- **Storage:** `chrome.storage.local`
- **Build system:** None — files are loaded directly
- **Package manager:** None — no `package.json`
- **Testing:** None — no test framework or test files
- **Linting/Formatting:** None — no ESLint, Prettier, or other tooling configured

## Development Setup

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" and select this repository directory
4. Visit `https://www.youtube.com/feed/history` to activate the content script
5. Click the extension icon to view scraped history in the popup

To regenerate icons, open `generate_icons.html` in a browser and use the download buttons.

## Key Configuration Constants

All configuration is hardcoded in `content.js`:

| Constant | Value | Purpose |
|---|---|---|
| `N_VIDEOS_TO_LOG` | 200 | Max videos to scrape per run |
| `LOCAL_API_ENDPOINT` | `http://127.0.0.1:5000/api/youtube/history` | API endpoint for sending history |
| `ENABLE_LOCAL_API` | `true` | Toggle API integration on/off |
| `MAX_HISTORY_SIZE` | 100 | Max videos retained in chrome.storage |

The API sends the 25 most recent unique videos per request.

## Chrome Storage Keys

- `watchedHistory` — Array of video objects (up to 100)
- `lastSentVideoUrls` — Array of URLs for API deduplication
- `apiStatus` — Object tracking API connection state (`lastAttempt`, `lastSuccess`, `errorCount`, `connected`)

## Code Conventions

- **Constants:** `UPPER_SNAKE_CASE` (e.g., `N_VIDEOS_TO_LOG`, `ENABLE_LOCAL_API`)
- **Functions/variables:** `camelCase` (e.g., `scrapeHistory`, `videoElements`)
- **Async patterns:** Promises and Fetch API (no async/await in content script)
- **Error handling:** try/catch blocks with console logging
- **Comments:** Section separators with `---` notation for major blocks
- **No TypeScript, no modules, no imports** — all files are standalone scripts

## Gap Analysis (vs. Production-Ready)

### Critical Gaps

1. **Server dependency** — The extension sends data to `http://127.0.0.1:5000/api/youtube/history` which requires a separate local server. All API-related code (`sendToLocalAPI`, `apiStatus` tracking, `apiSuccess`/`apiError` messaging, API status UI) should be removed or made fully optional. The extension should be self-contained.

2. **No CSV export** — There is no way to export watch history. Users need a "Download as CSV" button in the popup that exports all stored videos with columns: title, url, channel, channel_url, scraped_at.

3. **Storage cap too low** — `MAX_HISTORY_SIZE` is 100 videos. `chrome.storage.local` supports ~10MB, which can hold thousands of video records. The cap should be raised significantly (e.g., 5000+) or use `chrome.storage.local` quota detection.

4. **Hardcoded configuration** — All settings (`N_VIDEOS_TO_LOG`, `ENABLE_LOCAL_API`, `MAX_HISTORY_SIZE`) are constants in `content.js`. There is no options/settings page. Users should be able to configure behavior through `chrome.storage.sync` and an options page.

### Functional Gaps

5. **No search or filter** — The popup renders all videos with no way to search by title, channel, or date range.

6. **No pagination** — All videos are rendered at once in the popup DOM. With a larger history, this will cause performance issues.

7. **No "clear history" action** — Users cannot clear their stored history from the popup.

8. **Timestamp is scrape time, not watch time** — `scraped_at` reflects when the content script ran, not when the user actually watched the video. YouTube's history page may include relative time text (e.g., "Watched 2 hours ago") that could be scraped for better accuracy.

9. **No duplicate handling across sessions** — Deduplication only compares by URL within a single scrape batch. Rewatching a video just updates `scraped_at` — there's no watch count or history of views.

### Code Quality Gaps

10. **Excessive console logging** — Every scrape dumps full video lists to the console. Production code should use a debug flag or remove verbose logging.

11. **Dead code** — `background.js:141-153` contains a commented-out duplicate message listener.

12. **Unused permissions** — `host_permissions` for `localhost:3000` and `127.0.0.1:5000` are unnecessary without the API. The `scripting` permission is declared but never used (content scripts are injected declaratively via manifest). The `notifications` permission can be removed if the API is removed.

13. **Fragile YouTube selectors** — DOM selectors like `#dismissible.style-scope.ytd-video-renderer` are tightly coupled to YouTube's current markup. No fallback or detection when selectors break.

14. **No data validation** — Scraped data is stored without schema validation. Malformed entries could cause popup rendering errors.

## Development Roadmap (Serverless + CSV Export)

### Phase 1: Remove Server Dependency

**Files to modify:** `content.js`, `background.js`, `popup.html`, `popup.js`, `manifest.json`

- Remove `sendToLocalAPI()` function and all API call logic from `content.js`
- Remove `ENABLE_LOCAL_API`, `LOCAL_API_ENDPOINT` constants from `content.js`
- Remove `lastSentVideoUrls` storage key usage from `content.js`
- Remove API status tracking (`apiStatus` object, `updateApiStatus()`) from `background.js`
- Remove `apiSuccess`/`apiError` message handlers from `background.js`
- Remove API status UI section (`#apiStatus`, `#apiConnected`, `#apiDisconnected`) from `popup.html`
- Remove `updateApiStatusUI()` and related code from `popup.js`
- Remove `localhost:3000` and `127.0.0.1:5000` from `host_permissions` in `manifest.json`
- Remove `notifications` and `scripting` permissions from `manifest.json` (unused without API)

### Phase 2: Add CSV Export

**Files to modify:** `popup.html`, `popup.js`

- Add a "Download CSV" button to the popup header
- Implement `exportToCSV()` in `popup.js` that:
  - Reads `watchedHistory` from `chrome.storage.local`
  - Builds a CSV string with headers: `Title, URL, Channel, Channel URL, Date Scraped`
  - Properly escapes values containing commas, quotes, or newlines (RFC 4180)
  - Creates a Blob and triggers download via `URL.createObjectURL()` + temporary anchor element
  - Names the file `youtube-history-YYYY-MM-DD.csv`

### Phase 3: Improve Storage and Popup UX

**Files to modify:** `content.js`, `popup.html`, `popup.js`

- Raise `MAX_HISTORY_SIZE` to 5000
- Add a "Clear History" button to the popup with confirmation
- Add a search input that filters displayed videos by title/channel
- Add pagination or virtual scrolling (show 50 at a time with "Load More")
- Add a video count display ("Showing X of Y videos")

### Phase 4: Code Cleanup

**Files to modify:** all `.js` files

- Remove or gate all `console.log` statements behind a `DEBUG` flag
- Remove dead commented-out code from `background.js`
- Remove unused `scripting` permission from manifest
- Add basic data validation when storing scraped results

## Important Notes for AI Assistants

- **No build step required.** Changes to `.js`, `.html`, or `manifest.json` take effect after reloading the extension in `chrome://extensions/`.
- **YouTube DOM selectors are fragile.** The content script relies on specific CSS selectors like `#dismissible.style-scope.ytd-video-renderer` and `a#video-title` that may break if YouTube updates its markup.
- **Host permissions are scoped.** The manifest only allows access to `youtube.com/feed/history`, `localhost:3000`, and `127.0.0.1:5000`. Adding new external endpoints requires updating `host_permissions` in `manifest.json`.
- **No tests exist.** Any changes must be verified manually by loading the extension and testing on YouTube.
- **Manifest V3 constraints apply.** The background script is a service worker (no persistent state, no DOM access). Use `chrome.storage` for persistence.
- **All styling is inline** in `popup.html`. There are no external CSS files.
- **CSV export in extensions** — Chrome extension popups cannot use `<a download>` directly. Use `chrome.downloads.download()` API with a Blob URL, or create the Blob in the popup and use `URL.createObjectURL()`. The `downloads` permission must be added to `manifest.json` if using the downloads API.
