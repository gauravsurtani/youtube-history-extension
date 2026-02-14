// content.js - This script runs on the YouTube history page

const DEBUG = false;
function debugLog(...args) {
  if (DEBUG) console.log(...args);
}

debugLog("YouTube History Tracker: Content script loaded.");

// --- Configuration ---
// Fallback selectors: tried in order, first match wins.
// If YouTube changes its DOM, add new selectors at the top of each array.
const SELECTORS = {
  videoContainer: [
    "#dismissible.style-scope.ytd-video-renderer",
    "ytd-video-renderer #dismissible",
    "ytd-video-renderer",
  ],
  videoLink: [
    "a#video-title",
    "a[href*='/watch?v=']",
  ],
  channelName: [
    "ytd-channel-name #text a",
    "ytd-channel-name a",
    ".ytd-channel-name a",
  ],
  description: [
    "#description-text",
    ".metadata-snippet-text",
  ],
};

const N_VIDEOS_TO_LOG = 200;

// --- Selector Helpers ---

// Try each selector in the array against the parent; return first match or null
function queryWithFallback(parent, selectorArray) {
  for (const selector of selectorArray) {
    const el = parent.querySelector(selector);
    if (el) return el;
  }
  return null;
}

// Try each selector in the array via querySelectorAll; return first non-empty NodeList
function queryAllWithFallback(parent, selectorArray) {
  for (const selector of selectorArray) {
    const els = parent.querySelectorAll(selector);
    if (els.length > 0) return els;
  }
  return [];
}

// Validate that at least one video container selector finds elements on the page.
// If all fail, notify background script so the user sees a warning.
let selectorWarningFired = false;

function validateSelectors() {
  const containers = queryAllWithFallback(document, SELECTORS.videoContainer);
  if (containers.length > 0) {
    // Selectors working — clear any previous warning
    if (selectorWarningFired) {
      selectorWarningFired = false;
      chrome.runtime.sendMessage({ action: "selectorsRecovered" });
    }
    return true;
  }
  // All selectors failed
  if (!selectorWarningFired) {
    selectorWarningFired = true;
    chrome.runtime.sendMessage({ action: "selectorsBroken" });
  }
  return false;
}

// Validate a URL looks like a real YouTube watch URL
function isValidYouTubeUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('youtube.com') && parsed.pathname.startsWith('/watch');
  } catch {
    return false;
  }
}

// --- Core Scraping ---

function scrapeHistory() {
    debugLog("YouTube History Tracker: Scraping history...");

    // Validate selectors first
    if (!validateSelectors()) {
      debugLog("Selector validation failed — skipping scrape.");
      return;
    }

    const videosFound = [];
    const videoElements = queryAllWithFallback(document, SELECTORS.videoContainer);

    debugLog(`Found ${videoElements.length} potential video containers.`);

    if (videoElements.length === 0) {
        debugLog("No video containers found.");
        return;
    }

    Array.from(videoElements).forEach((element, index) => {
        if (index >= N_VIDEOS_TO_LOG) return;

        try {
            const linkElement = queryWithFallback(element, SELECTORS.videoLink);
            const channelElement = queryWithFallback(element, SELECTORS.channelName);
            const descriptionElement = queryWithFallback(element, SELECTORS.description);

            if (linkElement) {
                const video_url = linkElement.href;
                const video_title = linkElement.getAttribute('title') || linkElement.textContent.trim();
                const channel_name = channelElement ? channelElement.textContent.trim() : "Unknown Channel";
                const channel_url = channelElement ? channelElement.href : "";
                const description = descriptionElement ? descriptionElement.textContent.trim() : "";
                const timestamp = new Date().toISOString();

                if (video_url && video_title && isValidYouTubeUrl(video_url)) {
                    videosFound.push({
                        title: video_title,
                        url: video_url,
                        channel: channel_name,
                        channel_url: channel_url,
                        description: description,
                        scraped_at: timestamp
                    });
                } else if (video_url && video_title) {
                    // URL exists but isn't a standard watch URL — log but skip
                    debugLog("Skipping non-watch URL:", video_url);
                } else {
                    console.warn("Found link element but couldn't extract URL or Title:", linkElement);
                }
            }
        } catch (e) {
            console.error("Error processing a video element:", e, element);
        }
    });

    if (videosFound.length > 0) {
        debugLog(`\n--- Most Recent ${videosFound.length} Videos Found ---`);
        storeWatchHistory(videosFound);
    } else {
        debugLog("No valid video titles/URLs extracted. Check selectors.");
    }
}

// --- Storage ---

function storeWatchHistory(videos) {
    chrome.storage.local.get(['watchedHistory'], function(result) {
        let existingHistory = result.watchedHistory || [];
        const newHistory = [...existingHistory];

        videos.forEach(video => {
            if (!video.url || !video.title || typeof video.url !== 'string') return;

            video.title = String(video.title).trim();
            video.url = String(video.url).trim();
            video.channel = video.channel ? String(video.channel).trim() : 'Unknown Channel';

            const existingIndex = newHistory.findIndex(v => v.url === video.url);

            if (existingIndex >= 0) {
                newHistory[existingIndex].scraped_at = video.scraped_at;
            } else {
                newHistory.push(video);
            }
        });

        newHistory.sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));

        const MAX_HISTORY_SIZE = 5000;
        const limitedHistory = newHistory.slice(0, MAX_HISTORY_SIZE);

        chrome.storage.local.set({
            watchedHistory: limitedHistory
        }, function() {
            if (chrome.runtime.lastError) {
                console.error('Storage error:', chrome.runtime.lastError.message);
                chrome.runtime.sendMessage({
                    action: "storageError",
                    error: chrome.runtime.lastError.message
                });
                return;
            }
            debugLog(`Stored ${limitedHistory.length} videos in watch history.`);
        });
    });
}

// --- Change Detection ---

function hasNewContent(currentVideos, previouslyProcessedUrls) {
    if (!previouslyProcessedUrls || previouslyProcessedUrls.length === 0) {
        return true;
    }
    return currentVideos.some(video => !previouslyProcessedUrls.includes(video));
}

// --- Run Scraping ---
scrapeHistory();

// --- Handle Infinite Scroll ---
// Prefer a narrower observer target to reduce false positives from ads/recommendations
const targetNode = document.querySelector('ytd-section-list-renderer') ||
                   document.querySelector('ytd-app') ||
                   document.body;
const config = { childList: true, subtree: true };

let debounceTimer;
let lastProcessedVideoUrls = [];

const callback = function(mutationsList, observer) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        debugLog("YouTube History Tracker: Page changed, checking for new content...");

        const videoElements = queryAllWithFallback(document, SELECTORS.videoContainer);
        const currentVideoUrls = Array.from(videoElements)
            .slice(0, N_VIDEOS_TO_LOG)
            .map(element => {
                const linkElement = queryWithFallback(element, SELECTORS.videoLink);
                return linkElement ? linkElement.href : null;
            })
            .filter(url => url !== null);

        if (hasNewContent(currentVideoUrls, lastProcessedVideoUrls)) {
            debugLog("New content detected, re-scraping...");
            lastProcessedVideoUrls = currentVideoUrls;
            scrapeHistory();
        } else {
            debugLog("No new content detected, skipping scrape.");
        }
    }, 1000);
};

const observer = new MutationObserver(callback);
observer.observe(targetNode, config);

window.addEventListener('unload', () => observer.disconnect());

// Periodically re-run scrapeHistory to catch any changes
let lastPeriodicScrapeTime = Date.now();
setInterval(() => {
    const now = Date.now();
    if (now - lastPeriodicScrapeTime >= 60000) {
        debugLog("YouTube History Tracker: Periodic refresh scrape...");
        lastPeriodicScrapeTime = now;
        scrapeHistory();
    }
}, 60000);