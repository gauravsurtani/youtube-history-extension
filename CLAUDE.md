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

## Important Notes for AI Assistants

- **No build step required.** Changes to `.js`, `.html`, or `manifest.json` take effect after reloading the extension in `chrome://extensions/`.
- **YouTube DOM selectors are fragile.** The content script relies on specific CSS selectors like `#dismissible.style-scope.ytd-video-renderer` and `a#video-title` that may break if YouTube updates its markup.
- **Host permissions are scoped.** The manifest only allows access to `youtube.com/feed/history`, `localhost:3000`, and `127.0.0.1:5000`. Adding new external endpoints requires updating `host_permissions` in `manifest.json`.
- **No tests exist.** Any changes must be verified manually by loading the extension and testing on YouTube.
- **Manifest V3 constraints apply.** The background script is a service worker (no persistent state, no DOM access). Use `chrome.storage` for persistence.
- **All styling is inline** in `popup.html`. There are no external CSS files.
